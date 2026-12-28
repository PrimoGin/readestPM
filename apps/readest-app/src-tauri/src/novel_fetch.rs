// Downloads the pages of a web novel while the app is in the background or the
// screen is off. The order, the pace and the retries are in crates/page-queue;
// the page (src/services/novel/backgroundPages.ts) takes what arrived and turns
// it into chapters. An Android service keeps the app awake meanwhile.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use page_queue::{Answer, Delivery, Page, Run, Runs, State, Status, Trouble};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime, Webview};
use tauri_plugin_native_bridge::{ExportServiceRequest, FinishedNoticeRequest, NativeBridgeExt};

use crate::browser_fetch::{fetch_web_browser_resource, NO_CONNECTION, TIMED_OUT};

/// Its notification's name in ExportService.kt.
const WORK: &str = "novel";

pub struct NovelFetch(Runs);

pub fn init<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let dir = app.path().app_local_data_dir()?.join("novel-pages");
    app.manage(NovelFetch(Runs::new(dir)));
    Ok(())
}

/// In the reader's language; the page may be asleep when they are shown.
#[derive(Deserialize)]
pub struct Labels {
    pause: String,
    waiting: String,
    /// Once everything is here, before the page has looked at it.
    finished: String,
    stopped: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    id: String,
    title: String,
    urls: Vec<String>,
    headers: HashMap<String, String>,
    gap_ms: u64,
    /// Chapters that are here already, and all of them.
    had: usize,
    total: usize,
    labels: Labels,
}

#[derive(Serialize)]
pub struct Taken {
    delivery: Option<Delivery>,
    status: Status,
}

#[tauri::command]
pub async fn novel_fetch_start<R: Runtime>(
    app: AppHandle<R>,
    webview: Webview<R>,
    request: Request,
) -> Result<(), String> {
    let headers = request.headers.clone();
    let run = app.state::<NovelFetch>().0.start(
        &request.id,
        request.urls.clone(),
        Duration::from_millis(request.gap_ms),
        move |url| -> Answer {
            let (webview, headers) = (webview.clone(), headers.clone());
            Box::pin(async move {
                match fetch_web_browser_resource(webview, url, headers).await {
                    Ok(resource) => Ok(Page {
                        url: resource.url,
                        status: resource.status,
                        content_type: resource.content_type,
                        body: resource.body,
                    }),
                    Err(e) if e == NO_CONNECTION => Err(Trouble::Offline),
                    Err(e) if e == TIMED_OUT || e.starts_with("error ") => Err(Trouble::NoAnswer),
                    Err(_) => Err(Trouble::Hopeless),
                }
            })
        },
    );
    std::thread::Builder::new()
        .name("novel-notice".into())
        .spawn(move || show_progress(&app, &run, &request))
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn show_progress<R: Runtime>(app: &AppHandle<R>, run: &Arc<Run>, request: &Request) {
    let bridge = app.native_bridge();
    let _ = bridge.finished_notice(FinishedNoticeRequest::default());
    loop {
        let status = run.status();
        if status.state != State::Running {
            break;
        }
        let here = (request.had + status.done).min(request.total);
        let count = format!("{here}/{}", request.total);
        let shown = bridge.export_service(ExportServiceRequest {
            work: WORK.into(),
            running: true,
            title: request.title.clone(),
            text: match status.waiting {
                true => format!("{count} · {}", request.labels.waiting),
                false => count,
            },
            percent: (here * 100 / request.total.max(1)) as u32,
            fraction: here as f64 / request.total.max(1) as f64,
            pause: request.labels.pause.clone(),
        });
        match shown {
            Ok(answer) if answer.paused => run.pause(),
            Ok(_) => {}
            // The download goes on without it as long as the app is open.
            Err(error) => log::warn!("No download notification: {error}"),
        }
        std::thread::sleep(Duration::from_secs(1));
    }
    // Another run may have taken over the notification.
    let newest = app.state::<NovelFetch>().0.get(&request.id);
    if newest.is_some_and(|newest| !Arc::ptr_eq(&newest, run)) {
        return;
    }
    let text = match run.status().state {
        State::Finished => &request.labels.finished,
        State::Refused | State::Offline => &request.labels.stopped,
        State::Paused | State::Running => "",
    };
    if !text.is_empty() {
        let _ = bridge.finished_notice(FinishedNoticeRequest {
            title: request.title.clone(),
            text: text.into(),
            open: request.id.clone(),
        });
    }
    if !app.state::<NovelFetch>().0.is_busy() {
        let _ = bridge.export_service(ExportServiceRequest {
            work: WORK.into(),
            ..Default::default()
        });
    }
}

/// The next page that arrived; waits some seconds for one.
#[tauri::command]
pub async fn novel_fetch_take<R: Runtime>(app: AppHandle<R>, id: String) -> Result<Taken, String> {
    let run = app.state::<NovelFetch>().0.get(&id);
    let run = run.ok_or("this novel is not being downloaded")?;
    let delivery = run.take(Duration::from_secs(20)).await;
    Ok(Taken {
        delivery,
        status: run.status(),
    })
}

#[tauri::command]
pub async fn novel_fetch_pause<R: Runtime>(app: AppHandle<R>, id: String) -> Result<(), String> {
    if let Some(run) = app.state::<NovelFetch>().0.get(&id) {
        run.pause();
    }
    Ok(())
}

#[tauri::command]
pub async fn novel_fetch_pace<R: Runtime>(app: AppHandle<R>, gap_ms: u64) -> Result<(), String> {
    let gap = Duration::from_millis(gap_ms);
    app.state::<NovelFetch>().0.each(|run| run.set_gap(gap));
    Ok(())
}

/// Throws away pages that were not taken.
#[tauri::command]
pub async fn novel_fetch_clear<R: Runtime>(app: AppHandle<R>, id: String) -> Result<(), String> {
    app.state::<NovelFetch>().0.clear(&id);
    Ok(())
}

/// Replaces the notice of a finished download; none without a title.
#[tauri::command]
pub async fn novel_notice<R: Runtime>(
    app: AppHandle<R>,
    title: String,
    text: String,
    open: String,
) -> Result<(), String> {
    app.native_bridge()
        .finished_notice(FinishedNoticeRequest { title, text, open })
        .map_err(|e| e.to_string())
}

/// The novel whose notice opened the app; empty otherwise, and the next time.
#[tauri::command]
pub async fn novel_notice_opened<R: Runtime>(app: AppHandle<R>) -> Result<String, String> {
    app.native_bridge()
        .opened_notice()
        .map(|answer| answer.open)
        .map_err(|e| e.to_string())
}
