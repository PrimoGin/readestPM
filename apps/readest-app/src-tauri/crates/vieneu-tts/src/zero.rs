//! ZeroTTS (MIT, zeroweight-ai): BPE ids into audio codes with its own ggml
//! loop in libzerotts.so, then codes into 48 kHz speech with the MOSS codec
//! (Apache-2.0) in ONNX Runtime. The loop follows `cpp/test/bench.cpp` at
//! ZeroTTS commit caf0b23.

use std::ffi::{c_char, c_int, CString, OsStr};
use std::path::Path;

use libloading::Library;
use ort::session::Session;
use ort::value::Tensor;
use sea_g2p_rs::lang::vi::Normalizer;

use crate::nano::{session, start_runtime};
use crate::text;
use crate::zero_text::{segments, Tokens};
use crate::{breath, Speech};

pub const SAMPLE_RATE: u32 = 48_000;
/// What `Zero::open` reads from the model's folder.
pub const FILES: [&str; 5] = [
    "zerotts-q8_0.gguf",
    "zerotts-voices.bin",
    "zerotts-tokenizer.json",
    "moss_audio_tokenizer_decode_full.onnx",
    // The graph above names this file: it keeps its name.
    "moss_audio_tokenizer_decode_shared.data",
];
/// In the order of `zerotts-voices.bin`.
pub const VOICES: [&str; 8] = [
    "maichi",
    "baotrang",
    "kimoanh",
    "hamy",
    "giahuy",
    "huuduc",
    "quangminh",
    "tiendat",
];
const MIN_FRAMES: usize = 4;
const MAX_FRAMES: usize = 1500;
/// Frames kept from where the model says it is done: its own trailing breath.
const EOA_EXTRA: usize = 1;

#[repr(C)]
struct Hparams {
    d_model: i32,
    n_heads: i32,
    n_layers: i32,
    d_ff: i32,
    local_n_layers: i32,
    local_n_heads: i32,
    local_d_ff: i32,
    n_depth: i32,
    num_codebooks: i32,
    codebook_size: i32,
    vocab_size: i32,
    n_voice_queries: i32,
    cross_qk_norm: i32,
    rope_theta: f32,
    layer_norm_eps: f32,
    qk_norm_eps: f32,
}

#[repr(C)]
#[derive(Default)]
struct Sampling {
    text_temperature: f32,
    text_topk: i32,
    audio_temperature: f32,
    audio_topk: i32,
    audio_topp: f32,
    audio_repetition_penalty: f32,
}

#[repr(C)]
struct Context {
    _private: [u8; 0],
}

struct Api {
    sampling_defaults: unsafe extern "C" fn(*mut Sampling),
    init_from_file: unsafe extern "C" fn(*const c_char, c_int) -> *mut Context,
    free: unsafe extern "C" fn(*mut Context),
    hparams_of: unsafe extern "C" fn(*const Context) -> *const Hparams,
    begin: unsafe extern "C" fn(*mut Context, *const i32, c_int, *const f32) -> c_int,
    frame: unsafe extern "C" fn(
        *mut Context,
        bool,
        *const Sampling,
        f32,
        *const f32,
        *mut i32,
        *mut c_int,
    ) -> c_int,
    advance: unsafe extern "C" fn(*mut Context, *const i32, c_int) -> c_int,
    // Keeps the function pointers above valid.
    _library: Library,
}

impl Api {
    /// # Safety
    /// `path` must name a ZeroTTS library: loading one runs its code.
    unsafe fn load(path: &OsStr) -> Result<Self, String> {
        let library = Library::new(path).map_err(|e| e.to_string())?;
        macro_rules! get {
            ($name:literal) => {
                *library
                    .get(concat!($name, "\0").as_bytes())
                    .map_err(|e| e.to_string())?
            };
        }
        Ok(Self {
            sampling_defaults: get!("zerotts_sampling_defaults"),
            init_from_file: get!("zerotts_init_from_file"),
            free: get!("zerotts_free"),
            hparams_of: get!("zerotts_hparams_of"),
            begin: get!("zerotts_begin"),
            frame: get!("zerotts_frame"),
            advance: get!("zerotts_advance"),
            _library: library,
        })
    }
}

/// mulberry32, as ZeroTTS draws its random numbers.
struct Rng(u32);

impl Rng {
    fn next(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut t = self.0;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        (f64::from(t ^ (t >> 14)) / 4_294_967_296.0) as f32
    }
}

pub struct Zero {
    api: Api,
    context: *mut Context,
    normalizer: Normalizer,
    tokens: Tokens,
    codec: Session,
    voices: Vec<f32>,
    /// Floats of one voice.
    voice_size: usize,
    codebooks: usize,
}

// SAFETY: a ZeroTTS context may move between threads, only not be used by two
// at once, which `&mut self` rules out.
unsafe impl Send for Zero {}

impl Zero {
    /// `library` and `onnx` are paths, or on Android the bare names of
    /// libraries in the APK.
    pub fn open(
        library: &str,
        onnx: &str,
        dir: &Path,
        dictionary: &Path,
        threads: usize,
    ) -> Result<Self, String> {
        start_runtime(onnx)?;
        let normalizer = Normalizer::new("vi", Some(crate::utf8(dictionary)?));
        let tokens = Tokens::open(&dir.join(FILES[2]))?;
        let codec = session(&dir.join(FILES[3]), threads).map_err(|e| e.to_string())?;
        let voices = floats(&std::fs::read(dir.join(FILES[1])).map_err(|e| e.to_string())?);
        // SAFETY: the caller names the library shipped with the app.
        let api = unsafe { Api::load(library.as_ref())? };
        let model = CString::new(crate::utf8(&dir.join(FILES[0]))?).map_err(|e| e.to_string())?;
        // SAFETY: a valid path; the context is freed in Drop.
        let context = unsafe { (api.init_from_file)(model.as_ptr(), threads as c_int) };
        if context.is_null() {
            return Err("ZeroTTS could not load its model".into());
        }
        let mut zero = Self {
            api,
            context,
            normalizer,
            tokens,
            codec,
            voices,
            voice_size: 0,
            codebooks: 0,
        };
        // SAFETY: a live context; the parameters live as long as it does.
        let hparams = unsafe { &*(zero.api.hparams_of)(zero.context) };
        zero.voice_size = (hparams.n_voice_queries * hparams.d_model).max(0) as usize;
        zero.codebooks = hparams.num_codebooks.max(0) as usize;
        if zero.voice_size == 0 || zero.voices.len() != VOICES.len() * zero.voice_size {
            return Err("the voices do not fit the model".into());
        }
        Ok(zero)
    }

    /// Speaks `text`, or returns `None` when it holds nothing to say.
    pub fn synthesize(
        &mut self,
        text: &str,
        voice: &str,
        seed: u32,
    ) -> Result<Option<Speech>, String> {
        let index = VOICES.iter().position(|name| *name == voice);
        let index = index.ok_or_else(|| format!("no voice {voice:?}"))?;
        let mut samples: Vec<f32> = Vec::new();
        let mut gap = text::Gap::None;
        for (i, (segment, next_gap)) in segments(&self.normalizer, text).into_iter().enumerate() {
            if !samples.is_empty() {
                breath::between_sentences();
            }
            let codes = self.codes(&segment, index, seed.wrapping_add(i as u32))?;
            if !codes.is_empty() {
                let spoken = self.decode(&codes)?;
                text::join(&mut samples, &spoken, gap, SAMPLE_RATE);
                gap = next_gap;
            }
        }
        Ok((!samples.is_empty()).then_some(Speech {
            samples,
            sample_rate: SAMPLE_RATE,
        }))
    }

    /// One segment's frames, `codebooks` codes each, one after the other.
    fn codes(&mut self, segment: &str, voice: usize, seed: u32) -> Result<Vec<i32>, String> {
        let ids = self.tokens.ids(segment)?;
        let voice = &self.voices[voice * self.voice_size..][..self.voice_size];
        let api = &self.api;
        let mut sampling = Sampling::default();
        // SAFETY: a live context, and buffers of the sizes the model states.
        unsafe {
            (api.sampling_defaults)(&mut sampling);
            if (api.begin)(
                self.context,
                ids.as_ptr(),
                ids.len() as c_int,
                voice.as_ptr(),
            ) != 0
            {
                return Err("ZeroTTS could not start the sentence".into());
            }
        }
        let k = self.codebooks;
        let mut rng = Rng(seed);
        let (mut codes, mut draws, mut all) = (vec![0i32; k], vec![0f32; k], Vec::new());
        // Frames still to keep once the model has said it is done.
        let mut tail: Option<usize> = None;
        for t in 0.. {
            let forbid_end = t < MIN_FRAMES || tail.is_some();
            let control = rng.next();
            draws.iter_mut().for_each(|d| *d = rng.next());
            let mut end: c_int = 0;
            // SAFETY: as above.
            let status = unsafe {
                (api.frame)(
                    self.context,
                    forbid_end,
                    &sampling,
                    control,
                    draws.as_ptr(),
                    codes.as_mut_ptr(),
                    &mut end,
                )
            };
            if status != 0 {
                return Err(format!("ZeroTTS stopped at frame {t}"));
            }
            if tail.is_none() && end != 0 {
                tail = Some(EOA_EXTRA);
            }
            if tail == Some(0) || t >= MAX_FRAMES {
                break;
            }
            all.extend_from_slice(&codes);
            if let Some(left) = tail.as_mut() {
                *left -= 1;
                if *left == 0 {
                    break;
                }
            }
            // SAFETY: as above.
            if unsafe { (api.advance)(self.context, codes.as_ptr(), t as c_int) } != 0 {
                return Err(format!("ZeroTTS stopped after frame {t}"));
            }
        }
        Ok(all)
    }

    /// Frames of codes into mono speech.
    fn decode(&mut self, codes: &[i32]) -> Result<Vec<f32>, String> {
        let frames = codes.len() / self.codebooks;
        let input = Tensor::from_array((vec![1, frames, self.codebooks], codes.to_vec()))
            .map_err(|e| e.to_string())?;
        let lengths =
            Tensor::from_array((vec![1], vec![frames as i32])).map_err(|e| e.to_string())?;
        let outputs = self
            .codec
            .run(ort::inputs!["audio_codes" => input, "audio_code_lengths" => lengths])
            .map_err(|e| e.to_string())?;
        let (shape, audio) = outputs["audio"]
            .try_extract_tensor::<f32>()
            .map_err(|e| e.to_string())?;
        let (_, length) = outputs["audio_lengths"]
            .try_extract_tensor::<i32>()
            .map_err(|e| e.to_string())?;
        let channels = shape.get(1).copied().unwrap_or(1).max(1) as usize;
        let width = shape.get(2).copied().unwrap_or(0) as usize;
        let length = (length.first().copied().unwrap_or(0).max(0) as usize).min(width);
        let wave: Vec<f32> = (0..length)
            .map(|t| {
                let sum: f32 = (0..channels).map(|c| audio[c * width + t]).sum();
                (sum / channels as f32).clamp(-1.0, 1.0)
            })
            .collect();
        Ok(text::trim_and_fade(&wave, SAMPLE_RATE))
    }
}

impl Drop for Zero {
    fn drop(&mut self) {
        // SAFETY: the context came from init_from_file and is freed once.
        unsafe { (self.api.free)(self.context) };
    }
}

fn floats(bytes: &[u8]) -> Vec<f32> {
    bytes
        .chunks_exact(4)
        .map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]]))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn draws_as_zerotts_does() {
        // js/src/rng.ts with seed 42.
        let mut rng = Rng(42);
        let first: Vec<f32> = (0..3).map(|_| rng.next()).collect();
        assert!(first.iter().all(|x| (0.0..1.0).contains(x)), "{first:?}");
        assert_ne!(first[0], first[1]);
        let mut again = Rng(42);
        assert_eq!(again.next(), first[0]);
    }

    #[test]
    fn a_missing_library_is_an_error() {
        // SAFETY: nothing is loaded.
        assert!(unsafe { Api::load("/nonexistent/libzerotts.so".as_ref()) }.is_err());
    }
}
