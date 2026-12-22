// Books the reader queued to become MP3 files with the offline voices. The
// queue itself is in crates/vieneu-tts; this runs it on a thread of its own,
// with an Android service that keeps the app awake while it works. On iOS
// the files go to the app's Documents folder (the Files app shows it as
// readestPM), and ExportKeeper.swift keeps the app running while the phone
// is locked (iOS 26's continued processing task, or the export sound).

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, Runtime, State};
#[cfg(target_os = "android")]
use tauri_plugin_native_bridge::SaveAudioToMusicRequest;
use tauri_plugin_native_bridge::{ExportServiceRequest, NativeBridgeExt};
use vieneu_tts::install::Model;
use vieneu_tts::queue::{Entry, Job, Queue, Studio};
use vieneu_tts::service::Format;

use crate::vieneu::Vieneu;

/// Its notification's name in ExportService.kt.
const WORK: &str = "mp3";
const CHANGED: &str = "export-queue-changed";

pub struct ExportQueue(Arc<Queue>);

pub fn init<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let dir = app.path().app_local_data_dir()?.join("export-queue");
    app.manage(ExportQueue(Arc::new(Queue::new(dir))));
    Ok(())
}

#[derive(Clone, Serialize)]
pub struct Snapshot {
    running: bool,
    entries: Vec<Entry>,
}

fn snapshot(queue: &Queue) -> Snapshot {
    Snapshot {
        running: queue.is_running(),
        entries: queue.list(),
    }
}

struct AppStudio<R: Runtime> {
    app: AppHandle<R>,
    queue: Arc<Queue>,
    labels: Option<TimeLabels>,
}

/// How the notification says the time left, in the reader's language; `{h}`
/// and `{m}` stand for hours and minutes.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimeLabels {
    under_minute: String,
    minutes: String,
    hours: String,
}

/// Rounded the way the app shows it (src/pm/timeLeft.ts).
fn time_left(seconds: f64, labels: &TimeLabels) -> String {
    let minutes = (seconds / 60.0).ceil() as u64;
    if minutes < 1 {
        return labels.under_minute.clone();
    }
    // Past two hours, to ten minutes.
    let minutes = match minutes {
        m if m >= 120 => m.div_ceil(10) * 10,
        m => m,
    };
    if minutes < 60 {
        return labels.minutes.replace("{m}", &minutes.to_string());
    }
    labels
        .hours
        .replace("{h}", &(minutes / 60).to_string())
        .replace("{m}", &(minutes % 60).to_string())
}

impl<R: Runtime> Studio for AppStudio<R> {
    fn speak(
        &self,
        model: Model,
        voice: &str,
        text: &str,
        speed: f32,
        fast: bool,
    ) -> Result<Vec<u8>, String> {
        self.app
            .state::<Vieneu>()
            .service(model)
            .synthesize_at(text, voice, Format::Mp3, speed, fast)
    }

    #[cfg(target_os = "ios")]
    fn publish(&self, file: &Path, name: &str, folder: &str) -> Result<(), String> {
        let documents = self.app.path().document_dir().map_err(|e| e.to_string())?;
        let dir = ios_folder(&documents, folder);
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let dest = dir.join(name);
        // A rename when both are on the same disk, a copy otherwise.
        if std::fs::rename(file, &dest).is_err() {
            std::fs::copy(file, &dest).map_err(|e| e.to_string())?;
            let _ = std::fs::remove_file(file);
        }
        Ok(())
    }

    #[cfg(target_os = "android")]
    fn publish(&self, file: &Path, name: &str, folder: &str) -> Result<(), String> {
        let saved = self
            .app
            .native_bridge()
            .save_audio_to_music(SaveAudioToMusicRequest {
                src_path: file.to_string_lossy().into_owned(),
                file_name: name.into(),
                folder: folder.into(),
            })
            .map_err(|e| e.to_string())?;
        match saved.success {
            true => Ok(()),
            false => Err(saved.error.unwrap_or("could not save the file".into())),
        }
    }

    fn changed(&self) {
        let now = snapshot(&self.queue);
        // Not after a pause: it would ask the phone to keep the app running anew.
        let active = now.entries.iter().find(|entry| entry.active);
        if let Some(entry) = active.filter(|_| now.running) {
            let percent = (entry.progress * 100.0) as u32;
            let mut text = format!("{}/{} · {percent}%", entry.done_chapters, entry.chapters);
            if let (Some(seconds), Some(labels)) = (entry.seconds_left, &self.labels) {
                text = format!("{text} · {}", time_left(seconds, labels));
            }
            let shown = self
                .app
                .native_bridge()
                .export_service(ExportServiceRequest {
                    work: WORK.into(),
                    running: true,
                    title: entry.title.clone(),
                    text,
                    percent,
                    ..Default::default()
                });
            match shown {
                // Cancelled from iOS's Live Activity: the reader's pause.
                Ok(answer) if answer.paused => self.queue.pause(),
                Ok(_) => {}
                // The work goes on without it as long as the app is open.
                Err(error) => log::warn!("No export notification: {error}"),
            }
        }
        let _ = self.app.emit(CHANGED, now);
    }
}

/// `folder` as the export screen gives it ("readestPM/<book>"), kept inside
/// Documents whatever it says. The Files app already shows Documents as the
/// app's own readestPM folder, so the leading "readestPM" is left out.
#[cfg(any(target_os = "ios", test))]
fn ios_folder(documents: &Path, folder: &str) -> PathBuf {
    let mut dir = documents.to_path_buf();
    let parts = folder
        .split(['/', '\\'])
        .filter(|part| !part.is_empty() && *part != "." && *part != "..");
    for (i, part) in parts.enumerate() {
        if !(i == 0 && part == "readestPM") {
            dir.push(part);
        }
    }
    dir
}

#[tauri::command]
pub async fn export_list(state: State<'_, ExportQueue>) -> Result<Snapshot, String> {
    Ok(snapshot(&state.0))
}

/// Words a second each model read on this phone.
#[tauri::command]
pub async fn export_speeds(state: State<'_, ExportQueue>) -> Result<HashMap<Model, f64>, String> {
    Ok(state.0.speeds())
}

#[tauri::command]
pub async fn export_add(
    state: State<'_, ExportQueue>,
    job: Job,
    cover: Option<PathBuf>,
) -> Result<Snapshot, String> {
    state.0.add(&job, cover.as_deref())?;
    Ok(snapshot(&state.0))
}

#[tauri::command]
pub async fn export_remove(state: State<'_, ExportQueue>, id: String) -> Result<Snapshot, String> {
    state.0.remove(&id)?;
    Ok(snapshot(&state.0))
}

#[tauri::command]
pub async fn export_pause(state: State<'_, ExportQueue>) -> Result<Snapshot, String> {
    state.0.pause();
    Ok(snapshot(&state.0))
}

#[tauri::command]
pub async fn export_start<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, ExportQueue>,
    labels: Option<TimeLabels>,
) -> Result<Snapshot, String> {
    start(app, state.0.clone(), labels)
}

/// Goes on with an export the phone closed the app under, as when the screen
/// was off; not one the reader paused. None when there is none.
#[tauri::command]
pub async fn export_resume<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, ExportQueue>,
    labels: Option<TimeLabels>,
) -> Result<Option<Snapshot>, String> {
    let queue = state.0.clone();
    if !queue.was_cut_off() {
        return Ok(None);
    }
    start(app, queue, labels).map(Some)
}

fn start<R: Runtime>(
    app: AppHandle<R>,
    queue: Arc<Queue>,
    labels: Option<TimeLabels>,
) -> Result<Snapshot, String> {
    if queue.begin() {
        let studio = AppStudio {
            app: app.clone(),
            queue: queue.clone(),
            labels,
        };
        std::thread::Builder::new()
            .name("mp3-export".into())
            .spawn(move || {
                studio.queue.run(&studio);
                // Not when the reader has already started it again.
                if !studio.queue.is_running() {
                    let _ = app.native_bridge().export_service(ExportServiceRequest {
                        work: WORK.into(),
                        ..Default::default()
                    });
                }
            })
            .map_err(|e| e.to_string())?;
    }
    Ok(snapshot(&queue))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_ios_files_in_documents() {
        let documents = Path::new("/docs");
        assert_eq!(
            ios_folder(documents, "readestPM/Sách"),
            Path::new("/docs/Sách")
        );
        assert_eq!(
            ios_folder(documents, "a/readestPM"),
            Path::new("/docs/a/readestPM")
        );
        assert_eq!(ios_folder(documents, "../a/./b"), Path::new("/docs/a/b"));
    }

    #[test]
    fn says_the_time_left_roughly() {
        let labels = TimeLabels {
            under_minute: "<1".into(),
            minutes: "{m}m".into(),
            hours: "{h}h{m}".into(),
        };
        let say = |seconds| time_left(seconds, &labels);
        assert_eq!(say(20.0), "1m");
        assert_eq!(say(0.0), "<1");
        assert_eq!(say(59.0 * 60.0), "59m");
        assert_eq!(say(61.0 * 60.0), "1h1");
        assert_eq!(say(131.0 * 60.0), "2h20");
    }
}
