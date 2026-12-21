//! What the app asks for: install or remove the voices, read a text aloud,
//! and find the thread count this phone is fastest with.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::install::{self, assets, Model, CANCELLED};
use crate::nano::Nano;
use crate::zero::Zero;
use crate::{encode, Engine, Speech, Voice};

const TURBO_LIBRARY: &str = "audiocpp";
const NANO_LIBRARY: &str = "onnxruntime";
const ZERO_LIBRARY: &str = "zerotts";
const DEFAULT_THREADS: usize = 4;
/// What the speed test tries, up to the phone's number of cores.
const MEASURED_THREADS: [usize; 5] = [2, 4, 6, 8, 10];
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
    /// An earlier download of this model stopped halfway.
    pub started: bool,
    /// Includes the dictionary when another model brought it.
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

enum Loaded {
    Turbo(Engine),
    Nano(Box<Nano>),
    Zero(Box<Zero>),
}

impl Loaded {
    fn synthesize(
        &mut self,
        dir: &Path,
        text: &str,
        voice: &str,
    ) -> Result<Option<Speech>, String> {
        match self {
            Loaded::Turbo(engine) => {
                let voice = install::voice_dir(dir, voice).ok_or("no such voice")?;
                engine.synthesize(text, &Voice::in_dir(&voice), SEED)
            }
            Loaded::Nano(nano) => nano.synthesize(text, voice, SEED),
            Loaded::Zero(zero) => zero.synthesize(text, voice, SEED),
        }
    }
}

/// One model in its own folder; the folders of all models are side by side.
pub struct Service {
    model: Model,
    dir: PathBuf,
    engine: Mutex<Option<Loaded>>,
    installing: AtomicBool,
    cancelled: AtomicBool,
}

impl Service {
    pub fn new(model: Model, dir: PathBuf) -> Self {
        // Earlier versions kept the dictionary with the Turbo model.
        let _ = std::fs::rename(dir.join("sea_g2p.bin"), install::dictionary_path(&dir));
        Self {
            model,
            dir,
            engine: Mutex::new(None),
            installing: AtomicBool::new(false),
            cancelled: AtomicBool::new(false),
        }
    }

    /// Where the model's files are.
    pub fn dir(&self) -> &std::path::Path {
        &self.dir
    }

    /// Lets `work` replace the model's files, with the model unloaded and no
    /// download running.
    pub fn while_idle<T>(
        &self,
        work: impl FnOnce(&std::path::Path) -> Result<T, String>,
    ) -> Result<T, String> {
        if self.installing.load(Ordering::SeqCst) {
            return Err("still downloading".into());
        }
        let mut engine = self.engine();
        *engine = None;
        work(&self.dir)
    }

    pub fn status(&self) -> Status {
        let assets = assets(self.model);
        Status {
            supported: is_supported(),
            installed: install::is_installed(&self.dir, &assets),
            installing: self.installing.load(Ordering::SeqCst),
            started: install::is_started(&self.dir, &assets),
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
        let assets = assets(self.model);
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
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e.to_string()),
            _ => {}
        }
        // The last model takes the shared dictionary along.
        let others = self.dir.parent().and_then(|dir| dir.read_dir().ok());
        if !others.is_some_and(|mut all| all.any(|e| e.is_ok_and(|e| e.path().is_dir()))) {
            let _ = std::fs::remove_file(install::dictionary_path(&self.dir));
        }
        Ok(())
    }

    /// Empty when the text holds nothing to say. Blocks while another text is
    /// being spoken.
    pub fn synthesize(&self, text: &str, voice: &str, format: Format) -> Result<Vec<u8>, String> {
        self.synthesize_at(text, voice, format, 1.0, false)
    }

    /// As `synthesize`, read `speed` times as fast at the same pitch; `fast`
    /// makes the light voice quicker to make at some cost to its sound.
    pub fn synthesize_at(
        &self,
        text: &str,
        voice: &str,
        format: Format,
        speed: f32,
        fast: bool,
    ) -> Result<Vec<u8>, String> {
        self.check(voice)?;
        let mut engine = self.engine();
        if engine.is_none() {
            *engine = Some(self.open(self.threads())?);
        }
        let loaded = engine.as_mut().unwrap();
        if let Loaded::Nano(nano) = loaded {
            nano.set_fast(fast);
        }
        let speech = loaded.synthesize(&self.dir, text, voice);
        if let Loaded::Nano(nano) = loaded {
            nano.set_fast(false);
        }
        drop(engine);
        let speech = speech?.map(|speech| match speed {
            speed if speed == 1.0 => speech,
            speed => Speech {
                samples: crate::stretch::stretch(&speech.samples, speech.sample_rate, speed),
                sample_rate: speech.sample_rate,
            },
        });
        match (speech, format) {
            (None, _) => Ok(Vec::new()),
            (Some(speech), Format::Wav) => Ok(encode::wav(&speech)),
            (Some(speech), Format::Mp3) => encode::mp3(&speech),
        }
    }

    /// Speaks the same text with a few thread counts, reporting each as it is
    /// done, and keeps the fastest.
    pub fn measure(&self, voice: &str, on_result: impl Fn(Measurement)) -> Result<(), String> {
        self.check(voice)?;
        let mut engine = self.engine();
        let cores = std::thread::available_parallelism().map_or(4, |n| n.get());
        let mut results = Vec::new();
        for threads in MEASURED_THREADS.into_iter().filter(|n| *n <= cores.max(2)) {
            // One model in memory at a time.
            *engine = None;
            let mut candidate = self.open(threads)?;
            // The first run also pays for reading the model from storage.
            candidate.synthesize(&self.dir, "Xin chào.", voice)?;
            let start = Instant::now();
            let speech = candidate.synthesize(&self.dir, SAMPLE, voice)?;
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

    fn check(&self, voice: &str) -> Result<(), String> {
        let known = self.model.voices().contains(&voice);
        known
            .then_some(())
            .ok_or_else(|| format!("no voice {voice:?}"))
    }

    fn open(&self, threads: usize) -> Result<Loaded, String> {
        if !is_supported() {
            return Err("this phone's processor is not supported".into());
        }
        if !install::is_installed(&self.dir, &assets(self.model)) {
            return Err("the voices are not downloaded".into());
        }
        let dictionary = install::dictionary_path(&self.dir);
        match self.model {
            Model::Turbo => Engine::open(
                library(TURBO_LIBRARY).as_ref(),
                &install::model_path(&self.dir),
                &dictionary,
                threads,
            )
            .map(Loaded::Turbo),
            Model::Nano => Nano::open(&library(NANO_LIBRARY), &self.dir, &dictionary, threads)
                .map(|nano| Loaded::Nano(Box::new(nano))),
            Model::Zero => Zero::open(
                &library(ZERO_LIBRARY),
                &library(NANO_LIBRARY),
                &self.dir,
                &dictionary,
                threads,
            )
            .map(|zero| Loaded::Zero(Box::new(zero))),
        }
    }

    fn threads(&self) -> usize {
        saved_threads(&self.threads_file()).unwrap_or(DEFAULT_THREADS)
    }

    fn threads_file(&self) -> PathBuf {
        self.dir.join("threads")
    }

    fn engine(&self) -> MutexGuard<'_, Option<Loaded>> {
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

/// Where an engine library is: Android finds `lib<name>.so` in the APK's own
/// folder of libraries; on iOS it is `<name>.framework` in the app's
/// Frameworks folder (test-ios.yml puts it there).
fn library(name: &str) -> String {
    #[cfg(target_os = "ios")]
    if let Some(app) = std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf))
    {
        return app
            .join("Frameworks")
            .join(format!("{name}.framework"))
            .join(name)
            .to_string_lossy()
            .into_owned();
    }
    format!("lib{name}.so")
}

/// The library is built for these; without them it would crash the app.
fn is_supported() -> bool {
    #[cfg(all(target_arch = "aarch64", any(target_os = "android", target_os = "ios")))]
    {
        std::arch::is_aarch64_feature_detected!("dotprod")
            && std::arch::is_aarch64_feature_detected!("fp16")
    }
    #[cfg(not(all(target_arch = "aarch64", any(target_os = "android", target_os = "ios"))))]
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    fn service(name: &str) -> Service {
        let dir = std::env::temp_dir().join(format!("vieneu-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        Service::new(Model::Turbo, dir.join("turbo"))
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

    #[test]
    fn the_models_share_the_dictionary() {
        let turbo = service("share");
        let parent = turbo.dir.parent().unwrap().to_path_buf();
        let shared = parent.join("sea_g2p.bin");
        // Where earlier versions put it.
        std::fs::create_dir_all(&turbo.dir).unwrap();
        std::fs::write(turbo.dir.join("sea_g2p.bin"), "words").unwrap();
        let turbo = Service::new(Model::Turbo, turbo.dir);
        assert!(shared.is_file());

        let nano = Service::new(Model::Nano, parent.join("nano"));
        assert!(!nano.status().started);
        assert_eq!(nano.status().bytes, 5);
        std::fs::create_dir_all(&nano.dir).unwrap();
        std::fs::write(nano.dir.join("config.json.part"), "{").unwrap();
        assert!(nano.status().started);

        nano.remove().unwrap();
        assert!(shared.is_file());
        turbo.remove().unwrap();
        assert!(!shared.exists());
    }

    #[test]
    fn each_model_knows_its_own_voices() {
        let nano = Service::new(Model::Nano, std::env::temp_dir().join("vieneu-none"));
        assert!(nano.check("ai_han").is_ok());
        assert!(service("own").check("ai_han").is_err());
    }
}
