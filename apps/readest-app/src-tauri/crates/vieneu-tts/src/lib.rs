//! On-device VieNeu-TTS v3. Text becomes phonemes with sea-g2p; audio.cpp turns
//! them into 48 kHz speech (Turbo), or ONNX Runtime into 24 kHz speech (Nano).

mod batch;
pub mod breath;
pub mod encode;
mod ffi;
pub mod install;
pub mod nano;
pub mod pack;
pub mod queue;
pub mod service;
pub mod stretch;
mod text;
pub mod voices;
pub mod zero;
mod zero_text;

use std::ffi::{CString, OsStr};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::path::{Path, PathBuf};
use std::ptr;

use ffi::Api;
use sea_g2p_rs::g2p::G2PEngine;
use sea_g2p_rs::lang::vi::Normalizer;

const FAMILY: &str = "vieneu_v3_turbo";

/// A packaged preset voice: the files of `gguf/voices/<id>/`.
pub struct Voice {
    pub reference_codes: PathBuf,
    pub speaker_embedding: PathBuf,
}

impl Voice {
    pub fn in_dir(dir: &Path) -> Self {
        Self {
            reference_codes: dir.join("ref_codes.txt"),
            speaker_embedding: dir.join("speaker.emb.txt"),
        }
    }
}

pub struct Speech {
    /// Mono, -1.0..=1.0.
    pub samples: Vec<f32>,
    pub sample_rate: u32,
}

impl Speech {
    pub fn seconds(&self) -> f64 {
        self.samples.len() as f64 / f64::from(self.sample_rate)
    }
}

/// Vietnamese text to the phonemes the model reads.
pub struct Phonemizer {
    normalizer: Normalizer,
    engine: G2PEngine,
}

impl Phonemizer {
    pub fn open(dictionary: &Path) -> Result<Self, String> {
        let path = utf8(dictionary)?;
        let engine = G2PEngine::new(path).map_err(|e| format!("{path}: {e}"))?;
        Ok(Self {
            normalizer: Normalizer::new("vi", Some(path)),
            engine,
        })
    }

    /// Paragraphs stay on their own lines, where the model pauses longer.
    pub fn phonemize(&self, text: &str) -> Result<String, String> {
        // The library's own C interface guards against its panics the same way.
        catch_unwind(AssertUnwindSafe(|| {
            text.lines()
                .map(str::trim)
                .filter(|line| !line.is_empty())
                .map(|line| {
                    self.engine
                        .phonemize(&self.normalizer.normalize(line, true))
                })
                .filter(|line| !line.trim().is_empty())
                .collect::<Vec<_>>()
                .join("\n")
        }))
        .map_err(|_| "could not phonemize the text".to_string())
    }

    /// Phonemes in lengths the Nano model can say, with the pause after each.
    fn pieces(&self, text: &str) -> Result<Vec<Piece>, String> {
        catch_unwind(AssertUnwindSafe(|| {
            text.lines()
                .map(str::trim)
                .filter(|line| !line.is_empty())
                .flat_map(|line| text::pieces(&self.normalizer.normalize(line, true)))
                .map(|(piece, gap)| Piece {
                    phonemes: self.engine.phonemize(&piece),
                    gap,
                })
                .collect()
        }))
        .map_err(|_| "could not phonemize the text".to_string())
    }
}

struct Piece {
    phonemes: String,
    gap: text::Gap,
}

/// A loaded model. One synthesis at a time: `synthesize` takes `&mut self`.
pub struct Engine {
    phonemizer: Phonemizer,
    session: *mut ffi::Session,
    model: *mut ffi::Model,
    registry: *mut ffi::Registry,
    api: Api,
}

// SAFETY: audio.cpp handles may move between threads, only not be used by two
// at once, which `&mut self` rules out.
unsafe impl Send for Engine {}

impl Engine {
    /// `library` is a path, or on Android the bare name of a library in the APK.
    pub fn open(
        library: &OsStr,
        model: &Path,
        dictionary: &Path,
        threads: usize,
    ) -> Result<Self, String> {
        let phonemizer = Phonemizer::open(dictionary)?;
        // SAFETY: the caller names the audio.cpp build shipped with the app.
        let api = unsafe { Api::load(library)? };
        let mut engine = Self {
            phonemizer,
            session: ptr::null_mut(),
            model: ptr::null_mut(),
            registry: ptr::null_mut(),
            api,
        };
        let family = c_string(FAMILY)?;
        let model_path = c_string(utf8(model)?)?;
        let (task, mode, cpu) = (c_string("tts")?, c_string("offline")?, c_string("cpu")?);
        let config = ffi::ModelConfig {
            family_hint: family.as_ptr(),
            config_id: ptr::null(),
            weight_id: ptr::null(),
            model_spec_override: ptr::null(),
        };
        let backend = ffi::BackendConfig {
            backend: cpu.as_ptr(),
            device: 0,
            threads: threads.max(1) as i32,
        };
        // SAFETY: every pointer outlives its call, and `engine` frees whatever
        // was created, also when a later step fails.
        unsafe {
            let api = &engine.api;
            api.check((api.registry_create)(ptr::null(), &mut engine.registry))?;
            api.check((api.model_load)(
                engine.registry,
                model_path.as_ptr(),
                &config,
                ptr::null(),
                &mut engine.model,
            ))?;
            api.check((api.session_create)(
                engine.model,
                task.as_ptr(),
                mode.as_ptr(),
                &backend,
                ptr::null(),
                &mut engine.session,
            ))?;
        }
        Ok(engine)
    }

    /// Speaks `text`, or returns `None` when it holds nothing to say.
    pub fn synthesize(
        &mut self,
        text: &str,
        voice: &Voice,
        seed: u32,
    ) -> Result<Option<Speech>, String> {
        let phonemes = self.phonemizer.phonemize(text)?;
        if !phonemes.chars().any(char::is_alphabetic) {
            return Ok(None);
        }
        let api = &self.api;
        let phonemes = c_string(&phonemes)?;
        let options = [
            (
                "reference_codes_file",
                utf8(&voice.reference_codes)?.to_string(),
            ),
            (
                "speaker_embedding_file",
                utf8(&voice.speaker_embedding)?.to_string(),
            ),
            ("seed", seed.to_string()),
        ];
        // SAFETY: the guards free both handles on every path, and the samples
        // are copied before the result that owns them goes away.
        unsafe {
            let request = Guard((api.request_create)(), api.request_free);
            if request.0.is_null() {
                return Err(api.error());
            }
            // No language: the phonemes already settle the pronunciation, and
            // the model knows no language ids.
            api.check((api.request_set_text)(
                request.0,
                phonemes.as_ptr(),
                ptr::null(),
            ))?;
            for (key, value) in options {
                let (key, value) = (c_string(key)?, c_string(&value)?);
                api.check((api.request_set_option)(
                    request.0,
                    key.as_ptr(),
                    value.as_ptr(),
                ))?;
            }
            let mut output = Guard(ptr::null_mut(), api.result_free);
            api.check((api.session_run)(self.session, request.0, &mut output.0))?;
            let (mut data, mut frames, mut rate, mut channels) = (ptr::null(), 0, 0, 0);
            api.check((api.result_audio)(
                output.0,
                &mut data,
                &mut frames,
                &mut rate,
                &mut channels,
            ))?;
            if data.is_null() || frames == 0 || rate <= 0 || channels <= 0 {
                return Err("audio.cpp returned no audio".into());
            }
            let samples = std::slice::from_raw_parts(data, frames * channels as usize);
            Ok(Some(Speech {
                samples: to_mono(samples, channels as usize),
                sample_rate: rate as u32,
            }))
        }
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        // SAFETY: freeing null is a no-op, and nothing uses the handles later.
        unsafe {
            (self.api.session_free)(self.session);
            (self.api.model_free)(self.model);
            (self.api.registry_free)(self.registry);
        }
    }
}

struct Guard<T>(*mut T, unsafe extern "C" fn(*mut T));

impl<T> Drop for Guard<T> {
    fn drop(&mut self) {
        // SAFETY: the pointer came from the library that `self.1` belongs to.
        unsafe { (self.1)(self.0) }
    }
}

fn to_mono(samples: &[f32], channels: usize) -> Vec<f32> {
    samples
        .chunks_exact(channels)
        .map(|frame| frame.iter().sum::<f32>() / channels as f32)
        .collect()
}

fn utf8(path: &Path) -> Result<&str, String> {
    path.to_str()
        .ok_or_else(|| format!("{} is not UTF-8", path.display()))
}

fn c_string(text: &str) -> Result<CString, String> {
    CString::new(text).map_err(|_| "text contains a NUL byte".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn averages_channels() {
        assert_eq!(to_mono(&[1.0, 0.0, -0.5, 0.5], 2), [0.5, 0.0]);
    }

    #[test]
    fn a_missing_library_is_an_error() {
        // SAFETY: there is nothing to load.
        assert!(unsafe { Api::load(OsStr::new("/nonexistent/libaudiocpp.so")) }.is_err());
    }

    // Needs the dictionary: SEA_G2P_DICT=.../sea_g2p.bin cargo test
    #[test]
    fn phonemizes_paragraph_by_paragraph() {
        let Some(dictionary) = std::env::var_os("SEA_G2P_DICT") else {
            return;
        };
        let phonemizer = Phonemizer::open(Path::new(&dictionary)).unwrap();
        let phonemes = phonemizer
            .phonemize("Chương 856.\n\n  Xin chào.\n…\n")
            .unwrap();
        let lines: Vec<_> = phonemes.lines().collect();
        assert!(lines.len() >= 2, "{phonemes}");
        assert!(!phonemes.contains("856"), "{phonemes}");
        assert!(phonemizer.phonemize(" \n ").unwrap().is_empty());
    }
}
