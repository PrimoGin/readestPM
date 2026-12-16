// The offline Vietnamese voices (VieNeu-TTS v3 Turbo and Nano, and ZeroTTS). The engines and
// their files are in crates/vieneu-tts; these commands only carry the answers to
// JS. Only Android builds ship the native libraries, see build-apk.yml.

use std::sync::Arc;
use std::time::Duration;

use tauri::ipc::{Channel, Response};
use tauri::{AppHandle, Manager, Runtime, State};
use vieneu_tts::install::Model;
use vieneu_tts::service::{Format, Measurement, Service, Status};

pub struct Vieneu {
    turbo: Arc<Service>,
    nano: Arc<Service>,
    zero: Arc<Service>,
}

impl Vieneu {
    pub fn service(&self, model: Model) -> Arc<Service> {
        match model {
            Model::Turbo => self.turbo.clone(),
            Model::Nano => self.nano.clone(),
            Model::Zero => self.zero.clone(),
        }
    }
}

pub fn init<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let dir = app.path().app_local_data_dir()?.join("tts-models");
    app.manage(Vieneu {
        turbo: Arc::new(Service::new(Model::Turbo, dir.join("vieneu-v3-turbo"))),
        nano: Arc::new(Service::new(Model::Nano, dir.join("vieneu-v3-nano"))),
        zero: Arc::new(Service::new(Model::Zero, dir.join("zerotts"))),
    });
    Ok(())
}

/// Runs a blocking call off the threads that answer the UI.
async fn blocking<T: Send + 'static>(
    state: State<'_, Vieneu>,
    model: Model,
    work: impl FnOnce(&Service) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let service = state.service(model);
    tauri::async_runtime::spawn_blocking(move || work(&service))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn vieneu_status(state: State<'_, Vieneu>, model: Model) -> Result<Status, String> {
    blocking(state, model, |service| Ok(service.status())).await
}

#[tauri::command]
pub async fn vieneu_install(
    state: State<'_, Vieneu>,
    model: Model,
    on_bytes: Channel<u64>,
) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(20))
        // A stalled connection; the whole download may take long.
        .read_timeout(Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;
    let sent = std::sync::atomic::AtomicU64::new(0);
    state
        .service(model)
        .install(&client, |bytes| {
            use std::sync::atomic::Ordering::Relaxed;
            // About 500 messages for the whole download, not one per packet.
            if bytes.abs_diff(sent.load(Relaxed)) >= 500_000 {
                sent.store(bytes, Relaxed);
                let _ = on_bytes.send(bytes);
            }
        })
        .await
}

#[tauri::command]
pub fn vieneu_cancel_install(state: State<'_, Vieneu>, model: Model) {
    state.service(model).cancel_install();
}

#[tauri::command]
pub async fn vieneu_remove(state: State<'_, Vieneu>, model: Model) -> Result<(), String> {
    blocking(state, model, Service::remove).await
}

#[tauri::command]
pub async fn vieneu_unload(state: State<'_, Vieneu>, model: Model) -> Result<(), String> {
    blocking(state, model, |service| {
        service.unload();
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn vieneu_synthesize(
    state: State<'_, Vieneu>,
    model: Model,
    text: String,
    voice: String,
    format: Format,
) -> Result<Response, String> {
    blocking(state, model, move |service| {
        service.synthesize(&text, &voice, format)
    })
    .await
    .map(Response::new)
}

#[tauri::command]
pub async fn vieneu_measure(
    state: State<'_, Vieneu>,
    model: Model,
    voice: String,
    on_result: Channel<Measurement>,
) -> Result<(), String> {
    blocking(state, model, move |service| {
        service.measure(&voice, |result| {
            let _ = on_result.send(result);
        })
    })
    .await
}

/// Writes the model's files to one zip at `dest`, a path or a picked document.
#[tauri::command]
pub async fn vieneu_export<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, Vieneu>,
    model: Model,
    dest: String,
    on_file: Channel<(usize, usize)>,
) -> Result<(), String> {
    let mut opts = tauri_plugin_fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    let out = crate::backup_zip::open_location(&app, &dest, opts)?;
    let result = blocking(state, model, move |service| {
        vieneu_tts::pack::export(
            model,
            service.dir(),
            std::io::BufWriter::new(out),
            |done, total| {
                let _ = on_file.send((done, total));
            },
        )
    })
    .await;
    crate::backup_zip::release_location(&app, &dest);
    result
}

/// Puts back the voices of a zip that `vieneu_export` wrote; says which model.
#[tauri::command]
pub async fn vieneu_import<R: Runtime>(
    app: AppHandle<R>,
    state: State<'_, Vieneu>,
    src: String,
    on_file: Channel<(usize, usize)>,
) -> Result<Model, String> {
    let open = || {
        let mut opts = tauri_plugin_fs::OpenOptions::new();
        opts.read(true);
        crate::backup_zip::open_location(&app, &src, opts).map(std::io::BufReader::new)
    };
    let model = vieneu_tts::pack::model_of(open()?)?;
    let input = open()?;
    let result = blocking(state, model, move |service| {
        service.while_idle(|dir| {
            vieneu_tts::pack::import(
                input,
                |_| dir.to_path_buf(),
                |done, total| {
                    let _ = on_file.send((done, total));
                },
            )
        })
    })
    .await;
    crate::backup_zip::release_location(&app, &src);
    result
}
