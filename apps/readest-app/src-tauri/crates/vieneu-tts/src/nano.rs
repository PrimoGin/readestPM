//! VieNeu-TTS v3 Nano: phonemes to 24 kHz speech with four ONNX graphs. A port
//! of `vieneu/v3nano.py` (Apache-2.0), without the enrolment of new voices.

use std::collections::HashMap;
use std::f64::consts::{FRAC_PI_2, TAU};
use std::path::Path;
use std::sync::OnceLock;

use ort::session::{
    builder::{GraphOptimizationLevel, SessionBuilder},
    Session,
};
use ort::value::Tensor;
use serde::Deserialize;

use crate::text::{self, Gap};
use crate::{breath, Phonemizer, Speech};

pub const SAMPLE_RATE: u32 = 24_000;
const CHANNELS: usize = 144;
const SPEAKER: usize = 192;
const STYLE: [usize; 2] = [50, 256];
/// One voice in `voices.bin`: its speaker embedding, then its style.
const VOICE: usize = SPEAKER + STYLE[0] * STYLE[1];
/// The model learnt from clips of at most 15 seconds.
const MAX_SECONDS: f64 = 15.0;
const GUIDANCE: f32 = 3.0;
/// Steps are packed where the speech takes shape, so 8 of them are enough.
const STEPS: usize = 8;
/// Fewer steps for a faster export, at some cost to the voice.
pub const FAST_STEPS: usize = 6;
const SWAY: f64 = -1.0;

/// What `Nano::open` reads from the model's folder.
pub const FILES: [&str; 6] = [
    "config.json",
    "voices.bin",
    "duration_predictor.onnx",
    "text_encoder_int8.onnx",
    "codec_decoder_int8.onnx",
    "vector_estimator_int8.onnx",
];

#[derive(Deserialize)]
struct Config {
    vocab: HashMap<String, i64>,
    bos_id: i64,
    eos_id: i64,
    #[serde(default = "default_fps")]
    flow_fps: f64,
    voices: Vec<String>,
}

fn default_fps() -> f64 {
    24_000.0 / 256.0 / 6.0
}

/// A float array and its shape.
#[derive(Clone)]
struct Array {
    shape: Vec<usize>,
    data: Vec<f32>,
}

/// What the estimator is steered by: the text and the voice.
struct Condition {
    context: Array,
    speaker: Array,
    style: Array,
}

pub struct Nano {
    phonemizer: Phonemizer,
    text_encoder: Session,
    duration_predictor: Session,
    vector_estimator: Session,
    codec_decoder: Session,
    /// The estimator steers by the text and by nothing in one run.
    paired: bool,
    /// How many times the sound is moved from noise towards speech.
    steps: usize,
    config: Config,
    voices: Vec<f32>,
    /// Steering by nothing; guidance pushes away from it.
    nothing: Condition,
}

impl Nano {
    /// `library` is a path, or on Android the bare name of a library in the APK.
    pub fn open(
        library: &str,
        dir: &Path,
        dictionary: &Path,
        threads: usize,
    ) -> Result<Self, String> {
        start_runtime(library)?;
        let phonemizer = Phonemizer::open(dictionary)?;
        let config = std::fs::read_to_string(dir.join(FILES[0])).map_err(|e| e.to_string())?;
        let config: Config = serde_json::from_str(&config).map_err(|e| e.to_string())?;
        let voices = floats(&std::fs::read(dir.join(FILES[1])).map_err(|e| e.to_string())?);
        // The voice of nobody comes first.
        if voices.len() != (config.voices.len() + 1) * VOICE {
            return Err("the voices do not fit the model".into());
        }
        let session = |file: &str| session(&dir.join(file), threads).map_err(|e| e.to_string());
        let mut text_encoder = session(FILES[3])?;
        let (vector_estimator, paired) = match paired_session(&dir.join(FILES[5]), threads) {
            Ok(estimator) => (estimator, true),
            Err(_) => (session(FILES[5])?, false),
        };
        let (speaker, style) = voice_at(&voices, 0);
        let context = encode(&mut text_encoder, &[config.bos_id, config.eos_id], &style)?;
        Ok(Self {
            phonemizer,
            text_encoder,
            duration_predictor: session(FILES[2])?,
            vector_estimator,
            codec_decoder: session(FILES[4])?,
            paired,
            steps: STEPS,
            config,
            voices,
            nothing: Condition {
                context,
                speaker,
                style,
            },
        })
    }

    /// Speaks `text`, or returns `None` when it holds nothing to say.
    /// `fast` uses fewer steps, for exports where speed counts more.
    pub fn set_fast(&mut self, fast: bool) {
        self.steps = if fast { FAST_STEPS } else { STEPS };
    }

    pub fn synthesize(
        &mut self,
        text: &str,
        voice: &str,
        seed: u32,
    ) -> Result<Option<Speech>, String> {
        let index = self.config.voices.iter().position(|name| name == voice);
        let index = index.ok_or_else(|| format!("no voice {voice:?}"))?;
        let mut samples: Vec<f32> = Vec::new();
        let mut gap = Gap::None;
        for (i, piece) in self.phonemizer.pieces(text)?.into_iter().enumerate() {
            if !piece.phonemes.chars().any(char::is_alphabetic) {
                continue;
            }
            if !samples.is_empty() {
                breath::between_sentences();
            }
            let spoken = self.speak(&piece.phonemes, index + 1, seed.wrapping_add(i as u32))?;
            text::join(&mut samples, &spoken, gap, SAMPLE_RATE);
            gap = piece.gap;
        }
        Ok((!samples.is_empty()).then_some(Speech {
            samples,
            sample_rate: SAMPLE_RATE,
        }))
    }

    fn speak(&mut self, phonemes: &str, voice: usize, seed: u32) -> Result<Vec<f32>, String> {
        // Characters the model never saw are left out.
        let ids: Vec<i64> = std::iter::once(self.config.bos_id)
            .chain(phonemes.chars().filter_map(|c| {
                self.config
                    .vocab
                    .get(c.encode_utf8(&mut [0; 4]) as &str)
                    .copied()
            }))
            .chain([self.config.eos_id])
            .collect();
        let (speaker, style) = voice_at(&self.voices, voice);
        let context = encode(&mut self.text_encoder, &ids, &style)?;
        let wanted = Condition {
            context,
            speaker,
            style,
        };
        let seconds = self.seconds(&wanted)?.min(MAX_SECONDS);
        let frames = ((seconds * self.config.flow_fps).round() as usize).max(2);
        let mut sound = Array {
            shape: vec![1, CHANNELS, frames],
            data: noise(CHANNELS * frames, seed),
        };
        let times = times(self.steps, SWAY);
        for step in times.windows(2) {
            let (towards, away) = self.flows(&sound, step[0], &wanted)?;
            let length = step[1] - step[0];
            for ((x, v), u) in sound.data.iter_mut().zip(towards).zip(away) {
                *x += length * (u + GUIDANCE * (v - u));
            }
        }
        let outputs = self
            .codec_decoder
            .run(ort::inputs!["x" => tensor(&sound)?])
            .map_err(|e| e.to_string())?;
        let (_, wave) = outputs[0]
            .try_extract_tensor::<f32>()
            .map_err(|e| e.to_string())?;
        let wave: Vec<f32> = wave.iter().map(|s| s.clamp(-1.0, 1.0)).collect();
        Ok(text::trim_and_fade(&wave, SAMPLE_RATE))
    }

    /// Where the sound should move, steered by `wanted` and by nothing.
    fn flows(
        &mut self,
        sound: &Array,
        time: f32,
        wanted: &Condition,
    ) -> Result<(Vec<f32>, Vec<f32>), String> {
        if self.paired {
            match flow_pair(
                &mut self.vector_estimator,
                sound,
                time,
                wanted,
                &self.nothing,
            ) {
                Ok(both) => return Ok(both),
                // One at a time still works on the same graph.
                Err(_) => self.paired = false,
            }
        }
        let towards = flow(&mut self.vector_estimator, sound, time, wanted)?;
        let away = flow(&mut self.vector_estimator, sound, time, &self.nothing)?;
        Ok((towards, away))
    }

    fn seconds(&mut self, condition: &Condition) -> Result<f64, String> {
        let outputs = self
            .duration_predictor
            .run(ort::inputs![
                "ctx" => tensor(&condition.context)?,
                "ctx_mask" => everything(condition.context.shape[1])?,
                "spk" => tensor(&condition.speaker)?,
            ])
            .map_err(|e| e.to_string())?;
        let (_, log) = outputs[0]
            .try_extract_tensor::<f32>()
            .map_err(|e| e.to_string())?;
        log.first()
            .map(|s| f64::from(*s).exp())
            .filter(|s| s.is_finite())
            .ok_or_else(|| "the model gave no duration".into())
    }
}

/// Loads the library once; a failure is remembered too.
pub(crate) fn start_runtime(library: &str) -> Result<(), String> {
    static STARTED: OnceLock<Result<(), String>> = OnceLock::new();
    STARTED
        .get_or_init(|| {
            // ort panics later when the library is not there, so look first.
            // SAFETY: the caller names the ONNX Runtime shipped with the app.
            unsafe { libloading::Library::new(library) }
                .map(std::mem::forget)
                .map_err(|e| e.to_string())?;
            ort::init_from(library)
                .commit()
                .map(|_| ())
                .map_err(|e| e.to_string())
        })
        .clone()
}

pub(crate) fn session(path: &Path, threads: usize) -> ort::Result<Session> {
    builder(threads)?.commit_from_file(path)
}

/// The estimator, opened to take the text and nothing side by side.
fn paired_session(path: &Path, threads: usize) -> Result<Session, String> {
    let model = std::fs::read(path).map_err(|e| e.to_string())?;
    let model = crate::batch::allow_batches(&model)?;
    builder(threads)
        .and_then(|builder| builder.commit_from_memory(&model))
        .map_err(|e| e.to_string())
}

fn builder(threads: usize) -> ort::Result<SessionBuilder> {
    Session::builder()?
        .with_optimization_level(GraphOptimizationLevel::Level3)?
        .with_inter_threads(1)?
        .with_intra_threads(threads.max(1))?
        // Idle threads would keep the phone warm.
        .with_intra_op_spinning(false)
}

fn tensor(array: &Array) -> Result<Tensor<f32>, String> {
    Tensor::from_array((array.shape.clone(), array.data.clone())).map_err(|e| e.to_string())
}

/// A mask that hides nothing.
fn everything(length: usize) -> Result<Tensor<bool>, String> {
    Tensor::from_array((vec![1, length], vec![true; length])).map_err(|e| e.to_string())
}

fn encode(encoder: &mut Session, ids: &[i64], style: &Array) -> Result<Array, String> {
    let ids = Tensor::from_array((vec![1, ids.len()], ids.to_vec())).map_err(|e| e.to_string())?;
    let outputs = encoder
        .run(ort::inputs!["ids" => ids, "style" => tensor(style)?])
        .map_err(|e| e.to_string())?;
    let (shape, data) = outputs[0]
        .try_extract_tensor::<f32>()
        .map_err(|e| e.to_string())?;
    Ok(Array {
        shape: shape.iter().map(|n| *n as usize).collect(),
        data: data.to_vec(),
    })
}

/// Where the sound should move at `time`.
fn flow(
    estimator: &mut Session,
    sound: &Array,
    time: f32,
    condition: &Condition,
) -> Result<Vec<f32>, String> {
    let time = Array {
        shape: vec![1],
        data: vec![time],
    };
    let outputs = estimator
        .run(ort::inputs![
            "x" => tensor(sound)?,
            "t" => tensor(&time)?,
            "ctx" => tensor(&condition.context)?,
            "ctx_mask" => everything(condition.context.shape[1])?,
            "spk" => tensor(&condition.speaker)?,
            "style" => tensor(&condition.style)?,
        ])
        .map_err(|e| e.to_string())?;
    let (_, data) = outputs[0]
        .try_extract_tensor::<f32>()
        .map_err(|e| e.to_string())?;
    if data.len() != sound.data.len() {
        return Err("the model answered in another shape".into());
    }
    Ok(data.to_vec())
}

/// `flow` for two conditions in one run of the estimator. The shorter text is
/// padded and its padding masked, so each answer matches its own run.
fn flow_pair(
    estimator: &mut Session,
    sound: &Array,
    time: f32,
    first: &Condition,
    second: &Condition,
) -> Result<(Vec<f32>, Vec<f32>), String> {
    let pair = [first, second];
    let width = first.context.shape[2];
    let length = pair.iter().map(|c| c.context.shape[1]).max().unwrap_or(1);
    let mut context = Vec::with_capacity(2 * length * width);
    let mut mask = Vec::with_capacity(2 * length);
    for condition in pair {
        let own = condition.context.shape[1];
        context.extend_from_slice(&condition.context.data);
        context.resize(context.len() + (length - own) * width, 0.0);
        mask.extend((0..length).map(|i| i < own));
    }
    let both = |array: fn(&Condition) -> &Array| -> Result<Tensor<f32>, String> {
        let mut shape = array(first).shape.clone();
        shape[0] = 2;
        let data = [array(first).data.as_slice(), array(second).data.as_slice()].concat();
        Tensor::from_array((shape, data)).map_err(|e| e.to_string())
    };
    let mut shape = sound.shape.clone();
    shape[0] = 2;
    let sounds = [sound.data.as_slice(), sound.data.as_slice()].concat();
    let tensors = (
        Tensor::from_array((shape, sounds)).map_err(|e| e.to_string())?,
        Tensor::from_array((vec![2], vec![time, time])).map_err(|e| e.to_string())?,
        Tensor::from_array((vec![2, length, width], context)).map_err(|e| e.to_string())?,
        Tensor::from_array((vec![2, length], mask)).map_err(|e| e.to_string())?,
    );
    let outputs = estimator
        .run(ort::inputs![
            "x" => tensors.0,
            "t" => tensors.1,
            "ctx" => tensors.2,
            "ctx_mask" => tensors.3,
            "spk" => both(|c| &c.speaker)?,
            "style" => both(|c| &c.style)?,
        ])
        .map_err(|e| e.to_string())?;
    let (_, data) = outputs[0]
        .try_extract_tensor::<f32>()
        .map_err(|e| e.to_string())?;
    if data.len() != 2 * sound.data.len() {
        return Err("the model answered in another shape".into());
    }
    let (towards, away) = data.split_at(sound.data.len());
    Ok((towards.to_vec(), away.to_vec()))
}

fn voice_at(voices: &[f32], index: usize) -> (Array, Array) {
    let voice = &voices[index * VOICE..][..VOICE];
    let (speaker, style) = voice.split_at(SPEAKER);
    (
        Array {
            shape: vec![1, SPEAKER],
            data: speaker.to_vec(),
        },
        Array {
            shape: vec![1, STYLE[0], STYLE[1]],
            data: style.to_vec(),
        },
    )
}

fn floats(bytes: &[u8]) -> Vec<f32> {
    bytes
        .chunks_exact(4)
        .map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]]))
        .collect()
}

/// `steps` + 1 moments from 0 to 1; a negative `sway` makes the first ones short.
fn times(steps: usize, sway: f64) -> Vec<f32> {
    (0..=steps)
        .map(|i| {
            let u = i as f64 / steps as f64;
            (u + sway * ((FRAC_PI_2 * u).cos() - 1.0 + u)) as f32
        })
        .collect()
}

/// Normally distributed numbers, the same for the same seed (SplitMix64 and
/// Box-Muller).
fn noise(count: usize, seed: u32) -> Vec<f32> {
    let mut state = u64::from(seed).wrapping_add(1);
    let mut uniform = move || {
        state = state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64
    };
    (0..count)
        .map(|_| {
            let radius = (-2.0 * (1.0 - uniform()).ln()).sqrt();
            (radius * (TAU * uniform()).cos()) as f32
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn noise_is_normal_and_repeats() {
        let a = noise(100_000, 42);
        let mean = a.iter().sum::<f32>() / a.len() as f32;
        let variance = a.iter().map(|x| (x - mean).powi(2)).sum::<f32>() / a.len() as f32;
        assert!(
            mean.abs() < 0.02 && (variance - 1.0).abs() < 0.02,
            "{mean} {variance}"
        );
        assert_eq!(a[..9], noise(9, 42));
        assert_ne!(a[..9], noise(9, 43));
    }

    #[test]
    fn times_run_from_zero_to_one() {
        for sway in [0.0, -1.0] {
            let t = times(8, sway);
            assert_eq!(t.len(), 9);
            assert!(t[0].abs() < 1e-6 && (t[8] - 1.0).abs() < 1e-6, "{t:?}");
            assert!(t.windows(2).all(|w| w[0] < w[1]), "{t:?}");
        }
        assert!(times(8, -1.0)[1] < 1.0 / 8.0);
    }

    #[test]
    fn a_missing_library_is_an_error() {
        assert!(start_runtime("/nonexistent/libonnxruntime.so").is_err());
    }
}
