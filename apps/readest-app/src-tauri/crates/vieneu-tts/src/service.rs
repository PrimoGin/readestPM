//! What the app asks for: install or remove the voices, read a text aloud,
//! and find the thread count this phone is fastest with.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::install::{self, assets, CANCELLED};
use crate::{encode, Engine, Speech, Voice};

const LIBRARY: &str = "libaudiocpp.so";
const DEFAULT_THREADS: usize = 4;
/// Reads the same sentence the same way every time.
const SEED: u32 = 42;
const DOWNLOAD_ATTEMPTS: u32 = 5;
const SAMPLE: &str = "Trời vừa hửng sáng, con tàu chậm rãi rời bến. Trên boong, \
    người thủy thủ già kéo cao cổ áo, lặng nhìn những ngọn đèn của thành phố nhỏ dần phía sau.";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    /// The processor has the instructions the library is built for.
    pub supported: bool,
    pub installed: bool,
    pub installing: bool,
    pub bytes: u64,
    pub total_bytes: u64,
}

#[derive(Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Wav,
    Mp3,
}

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Measurement {
    pub threads: usize,
    /// Seconds of speech made in one second.
    pub speed: f64,
}

pub struct Service {
    dir: PathBuf,
    engine: Mutex<Option<Engine>>,
    installing: AtomicBool,
    cancelled: AtomicBool,
}

impl Service {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            engine: Mutex::new(None),
            installing: AtomicBool::new(false),
            cancelled: AtomicBool::new(false),
        }
    }

    pub fn status(&self) -> Status {
        let assets = assets();
        Status {
            supported: is_supported(),
            installed: install::is_installed(&self.dir, &assets),
            installing: self.installing.load(Ordering::SeqCst),
            bytes: install::bytes_on_disk(&self.dir, &assets),
            total_bytes: install::total_bytes(&assets),
        }
    }

    /// `on_bytes` gets the bytes on disk so far. A lost connection is tried
    /// again; what arrived is kept either way.
    pub async fn install(
        &self,
        client: &reqwest::Client,
        on_bytes: impl Fn(u64),
    ) -> Result<(), String> {
        if self.installing.swap(true, Ordering::SeqCst) {
            return Err("already downloading".into());
        }
        // Also when the caller drops this future halfway.
        let _done = Reset(&self.installing);
        self.cancelled.store(false, Ordering::SeqCst);
        let assets = assets();
        let mut attempt = 1;
        loop {
            let result =
                install::install(client, &self.dir, &assets, &self.cancelled, &on_bytes).await;
            match result {
                Err(_) if self.cancelled.load(Ordering::SeqCst) => return Err(CANCELLED.into()),
                Err(_) if attempt < DOWNLOAD_ATTEMPTS => {
                    tokio::time::sleep(Duration::from_secs(u64::from(attempt) * 2)).await;
                    attempt += 1;
                }
                result => return result,
            }
        }
    }

    pub fn cancel_install(&self) {
        self.cancelled.store(true, Ordering::SeqCst);
    }

    /// Frees the model's memory; the next text loads it again.
    pub fn unload(&self) {
        *self.engine() = None;
    }

    pub fn remove(&self) -> Result<(), String> {
        if self.installing.load(Ordering::SeqCst) {
            return Err("still downloading".into());
        }
        let mut engine = self.engine();
        *engine = None;
        match std::fs::remove_dir_all(&self.dir) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        }
    }

    /// Empty when the text holds nothing to say. Blocks while another text is
    /// being spoken.
    pub fn synthesize(&self, text: &str, voice: &str, format: Format) -> Result<Vec<u8>, String> {
        let voice_dir =
            install::voice_dir(&self.dir, voice).ok_or_else(|| format!("no voice {voice:?}"))?;
        let mut engine = self.engine();
        if engine.is_none() {
            *engine = Some(self.open(self.threads())?);
        }
        let speech = engine
            .as_mut()
            .unwrap()
            .synthesize(text, &Voice::in_dir(&voice_dir), SEED)?;
        drop(engine);
        match (speech, format) {
            (None, _) => Ok(Vec::new()),
            (Some(speech), Format::Wav) => Ok(encode::wav(&speech)),
            (Some(speech), Format::Mp3) => encode::mp3(&speech),
        }
    }

    /// Speaks the same text with a few thread counts, reporting each as it is
    /// done, and keeps the fastest.
    pub fn measure(&self, voice: &str, on_result: impl Fn(Measurement)) -> Result<(), String> {
        let voice_dir =
            install::voice_dir(&self.dir, voice).ok_or_else(|| format!("no voice {voice:?}"))?;
        let voice = Voice::in_dir(&voice_dir);
        let mut engine = self.engine();
        let cores = std::thread::available_parallelism().map_or(4, |n| n.get());
        let mut results = Vec::new();
        for threads in [2, 4, 6].into_iter().filter(|n| *n <= cores.max(2)) {
            // One model in memory at a time.
            *engine = None;
            let mut candidate = self.open(threads)?;
            // The first run also pays for reading the model from storage.
            candidate.synthesize("Xin chào.", &voice, SEED)?;
            let start = Instant::now();
            let speech = candidate.synthesize(SAMPLE, &voice, SEED)?;
            let spent = start.elapsed().as_secs_f64();
            let seconds = speech.as_ref().map_or(0.0, Speech::seconds);
            let result = Measurement {
                threads,
                speed: seconds / spent,
            };
            on_result(result);
            results.push(result);
            *engine = Some(candidate);
        }
        *engine = None;
        if let Some(best) = results.iter().max_by(|a, b| a.speed.total_cmp(&b.speed)) {
            std::fs::write(self.threads_file(), best.threads.to_string())
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    fn open(&self, threads: usize) -> Result<Engine, String> {
        if !is_supported() {
            return Err("this phone's processor is not supported".into());
        }
        if !install::is_installed(&self.dir, &assets()) {
            return Err("the voices are not downloaded".into());
        }
        Engine::open(
            LIBRARY.as_ref(),
            &install::model_path(&self.dir),
            &install::dictionary_path(&self.dir),
            threads,
        )
    }

    fn threads(&self) -> usize {
        saved_threads(&self.threads_file()).unwrap_or(DEFAULT_THREADS)
    }

    fn threads_file(&self) -> PathBuf {
        self.dir.join("threads")
    }

    fn engine(&self) -> MutexGuard<'_, Option<Engine>> {
        // An engine that panicked mid-sentence is not used again.
        self.engine.lock().unwrap_or_else(|poisoned| {
            self.engine.clear_poison();
            let mut guard = PoisonError::into_inner(poisoned);
            *guard = None;
            guard
        })
    }
}

struct Reset<'a>(&'a AtomicBool);

impl Drop for Reset<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

fn saved_threads(file: &Path) -> Option<usize> {
    let threads = std::fs::read_to_string(file).ok()?.trim().parse().ok()?;
    (1..=16).contains(&threads).then_some(threads)
}

/// The library is built for these; without them it would crash the app.
fn is_supported() -> bool {
    #[cfg(all(target_arch = "aarch64", target_os = "android"))]
    {
        std::arch::is_aarch64_feature_detected!("dotprod")
            && std::arch::is_aarch64_feature_detected!("fp16")
    }
    #[cfg(not(all(target_arch = "aarch64", target_os = "android")))]
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    fn service(name: &str) -> Service {
        let dir = std::env::temp_dir().join(format!("vieneu-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        Service::new(dir)
    }

    #[test]
    fn says_why_it_cannot_speak() {
        let service = service("empty");
        assert!(!service.status().installed);
        let unknown = service.synthesize("chào", "../x", Format::Wav);
        assert!(unknown.unwrap_err().contains("no voice"));
        assert!(service
            .synthesize("chào", "xuan_vinh", Format::Wav)
            .is_err());
    }

    #[test]
    fn removes_everything_and_twice() {
        let service = service("remove");
        std::fs::create_dir_all(service.dir.join("voices")).unwrap();
        std::fs::write(service.threads_file(), "6").unwrap();
        assert_eq!(service.threads(), 6);
        service.remove().unwrap();
        assert!(!service.dir.exists());
        service.remove().unwrap();
        assert_eq!(service.threads(), DEFAULT_THREADS);
    }

    #[test]
    fn ignores_a_broken_thread_count() {
        let service = service("threads");
        std::fs::create_dir_all(&service.dir).unwrap();
        for text in ["", "many", "0", "900"] {
            std::fs::write(service.threads_file(), text).unwrap();
            assert_eq!(service.threads(), DEFAULT_THREADS, "{text:?}");
        }
    }
}
