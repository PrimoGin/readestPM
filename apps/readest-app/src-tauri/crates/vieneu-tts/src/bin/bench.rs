//! Speaks a text file and reports the speed.
//! bench <libaudiocpp, libonnxruntime for the light model, or libzerotts> <folder for the model> <voice> <text file> <out.wav> [threads]
//! For ZeroTTS, ORT_LIB names the ONNX Runtime library. FAST=1 makes the light voice as a fast export does.

use std::sync::atomic::AtomicBool;
use std::time::Instant;
use std::{env, fs, path::Path};

use vieneu_tts::install::{self, Model};
use vieneu_tts::{encode, nano::Nano, zero::Zero, Engine, Speech, Voice};

fn main() -> Result<(), String> {
    let args: Vec<String> = env::args().skip(1).collect();
    let [library, dir, voice, text, out, rest @ ..] = args.as_slice() else {
        return Err("usage: bench <lib> <model folder> <voice> <text> <out.wav> [threads]".into());
    };
    let threads = rest.first().and_then(|n| n.parse().ok()).unwrap_or(4);

    let dir = Path::new(dir);
    let model = if library.contains("onnxruntime") {
        Model::Nano
    } else if library.contains("zerotts") {
        Model::Zero
    } else {
        Model::Turbo
    };
    let start = Instant::now();
    tokio::runtime::Runtime::new()
        .map_err(|e| e.to_string())?
        .block_on(install::install(
            &reqwest::Client::new(),
            dir,
            &install::assets(model),
            &AtomicBool::new(false),
            |_| {},
        ))?;
    println!("download: {:.1}s", start.elapsed().as_secs_f64());

    let start = Instant::now();
    let dictionary = install::dictionary_path(dir);
    let mut speak: Box<dyn FnMut(&str) -> Result<Option<Speech>, String>> = match model {
        Model::Turbo => {
            let mut engine = Engine::open(
                library.as_ref(),
                &install::model_path(dir),
                &dictionary,
                threads,
            )?;
            let voice = Voice::in_dir(&install::voice_dir(dir, voice).ok_or("no such voice")?);
            Box::new(move |text| engine.synthesize(text, &voice, 42))
        }
        Model::Nano => {
            let mut engine = Nano::open(library, dir, &dictionary, threads)?;
            // FAST=1 speaks as a fast export does.
            engine.set_fast(env::var("FAST").is_ok_and(|v| v == "1"));
            Box::new(move |text| engine.synthesize(text, voice, 42))
        }
        Model::Zero => {
            let onnx = env::var("ORT_LIB").map_err(|_| "ORT_LIB is not set")?;
            let mut engine = Zero::open(library, &onnx, dir, &dictionary, threads)?;
            Box::new(move |text| engine.synthesize(text, voice, 42))
        }
    };
    println!("load: {:.2}s", start.elapsed().as_secs_f64());

    let text = fs::read_to_string(text).map_err(|e| e.to_string())?;
    let (mut audio, mut rate, mut spent) = (Vec::new(), 48_000, 0.0);
    // One paragraph at a time, as the reader asks for it.
    for paragraph in text.lines().filter(|line| !line.trim().is_empty()) {
        let start = Instant::now();
        if let Some(speech) = speak(paragraph)? {
            let elapsed = start.elapsed().as_secs_f64();
            println!("{:.1}s of speech in {elapsed:.1}s", speech.seconds());
            spent += elapsed;
            rate = speech.sample_rate;
            audio.extend(speech.samples);
        }
    }
    let speech = Speech {
        samples: audio,
        sample_rate: rate,
    };
    let seconds = speech.seconds();
    println!(
        "total: {seconds:.1}s of speech in {spent:.1}s, {threads} threads, RTF {:.3}",
        spent / seconds
    );
    fs::write(Path::new(out).with_extension("mp3"), encode::mp3(&speech)?)
        .map_err(|e| e.to_string())?;
    fs::write(out, encode::wav(&speech)).map_err(|e| e.to_string())
}
