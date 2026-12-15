//! Speaks a text file and reports the speed.
//! bench <libaudiocpp> <folder for the model> <voice> <text file> <out.wav> [threads]

use std::sync::atomic::AtomicBool;
use std::time::Instant;
use std::{env, fs, path::Path};

use vieneu_tts::{encode, install, Engine, Speech, Voice};

fn main() -> Result<(), String> {
    let args: Vec<String> = env::args().skip(1).collect();
    let [library, dir, voice, text, out, rest @ ..] = args.as_slice() else {
        return Err("usage: bench <lib> <model folder> <voice> <text> <out.wav> [threads]".into());
    };
    let threads = rest.first().and_then(|n| n.parse().ok()).unwrap_or(4);

    let dir = Path::new(dir);
    let start = Instant::now();
    tokio::runtime::Runtime::new()
        .map_err(|e| e.to_string())?
        .block_on(install::install(
            &reqwest::Client::new(),
            dir,
            &install::assets(),
            &AtomicBool::new(false),
            |_| {},
        ))?;
    println!("download: {:.1}s", start.elapsed().as_secs_f64());

    let start = Instant::now();
    let mut engine = Engine::open(
        library.as_ref(),
        &install::model_path(dir),
        &install::dictionary_path(dir),
        threads,
    )?;
    println!("load: {:.2}s", start.elapsed().as_secs_f64());

    let text = fs::read_to_string(text).map_err(|e| e.to_string())?;
    let voice = Voice::in_dir(&install::voice_dir(dir, voice).ok_or("no such voice")?);
    let (mut audio, mut rate, mut spent) = (Vec::new(), 48_000, 0.0);
    // One paragraph at a time, as the reader asks for it.
    for paragraph in text.lines().filter(|line| !line.trim().is_empty()) {
        let start = Instant::now();
        if let Some(speech) = engine.synthesize(paragraph, &voice, 42)? {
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
