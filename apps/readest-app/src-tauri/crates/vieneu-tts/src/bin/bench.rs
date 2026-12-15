//! Speaks a text file and reports the speed.
//! bench <libaudiocpp> <model.gguf> <sea_g2p.bin> <voice dir> <text file> <out.wav> [threads]

use std::time::Instant;
use std::{env, fs, path::Path};

use vieneu_tts::{Engine, Voice};

fn main() -> Result<(), String> {
    let args: Vec<String> = env::args().skip(1).collect();
    let [library, model, dictionary, voice, text, out, rest @ ..] = args.as_slice() else {
        return Err(
            "usage: bench <lib> <model> <dict> <voice dir> <text> <out.wav> [threads]".into(),
        );
    };
    let threads = rest.first().and_then(|n| n.parse().ok()).unwrap_or(4);

    let start = Instant::now();
    let mut engine = Engine::open(
        library.as_ref(),
        Path::new(model),
        Path::new(dictionary),
        threads,
    )?;
    println!("load: {:.2}s", start.elapsed().as_secs_f64());

    let text = fs::read_to_string(text).map_err(|e| e.to_string())?;
    let voice = Voice::in_dir(Path::new(voice));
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
    let seconds = audio.len() as f64 / f64::from(rate);
    println!(
        "total: {seconds:.1}s of speech in {spent:.1}s, {threads} threads, RTF {:.3}",
        spent / seconds
    );
    fs::write(out, wav(&audio, rate)).map_err(|e| e.to_string())
}

fn wav(samples: &[f32], rate: u32) -> Vec<u8> {
    let bytes = samples.len() as u32 * 2;
    let mut out = Vec::with_capacity(44 + bytes as usize);
    out.extend(b"RIFF");
    out.extend((36 + bytes).to_le_bytes());
    out.extend(b"WAVEfmt ");
    out.extend(16u32.to_le_bytes());
    out.extend(1u16.to_le_bytes());
    out.extend(1u16.to_le_bytes());
    out.extend(rate.to_le_bytes());
    out.extend((rate * 2).to_le_bytes());
    out.extend(2u16.to_le_bytes());
    out.extend(16u16.to_le_bytes());
    out.extend(b"data");
    out.extend(bytes.to_le_bytes());
    for sample in samples {
        out.extend(((sample.clamp(-1.0, 1.0) * 32767.0) as i16).to_le_bytes());
    }
    out
}
