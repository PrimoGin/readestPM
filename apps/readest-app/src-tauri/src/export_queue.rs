// Books the reader queued to become MP3 files with the offline voices. The
// queue itself is in crates/vieneu-tts; this runs it on a thread of its own,
// with an Android service that keeps the app awake while it works.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime, State};
use tauri_plugin_native_bridge::{ExportServiceRequest, NativeBridgeExt, SaveAudioToMusicRequest};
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
}

impl<R: Runtime> Studio for AppStudio<R> {
    fn speak(&self, model: Model, voice: &str, text: &str) -> Result<Vec<u8>, String> {
        self.app
            .state::<Vieneu>()
            .service(model)
            .synthesize(text, voice, Format::Mp3)
    }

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
        if let Some(entry) = now.entries.iter().find(|entry| entry.active) {
            let percent = (entry.progress * 100.0) as u32;
            let shown = self
                .app
                .native_bridge()
                .export_service(ExportServiceRequest {
                    work: WORK.into(),
                    running: true,
                    title: entry.title.clone(),
                    text: format!("{}/{} · {percent}%", entry.done_chapters, entry.chapters),
                    percent,
                    ..Default::default()
                });
            // The work goes on without it as long as the app is open.
            if let Err(error) = shown {
                log::warn!("No export notification: {error}");
            }
        }
        let _ = self.app.emit(CHANGED, now);
    }
}

#[tauri::command]
pub async fn export_list(state: State<'_, ExportQueue>) -> Result<Snapshot, String> {
    Ok(snapshot(&state.0))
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
) -> Result<Snapshot, String> {
    let queue = state.0.clone();
    if queue.begin() {
        let studio = AppStudio {
            app: app.clone(),
            queue: queue.clone(),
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
