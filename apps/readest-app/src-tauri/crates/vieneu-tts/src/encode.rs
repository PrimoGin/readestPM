//! Speech to bytes: WAV for the player, MP3 for exported files.

use mp3lame_encoder::{Bitrate, Builder, FlushNoGap, MonoPcm, Quality};

use crate::Speech;

fn to_i16(samples: &[f32]) -> Vec<i16> {
    samples
        .iter()
        .map(|s| (s.clamp(-1.0, 1.0) * 32767.0) as i16)
        .collect()
}

/// 16-bit mono WAV.
pub fn wav(speech: &Speech) -> Vec<u8> {
    let bytes = speech.samples.len() as u32 * 2;
    let rate = speech.sample_rate;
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
    for sample in to_i16(&speech.samples) {
        out.extend(sample.to_le_bytes());
    }
    out
}

/// Constant-bitrate MP3 frames without a header, so pieces can be joined.
pub fn mp3(speech: &Speech) -> Result<Vec<u8>, String> {
    let mut builder = Builder::new().ok_or("could not start the MP3 encoder")?;
    let text = |e: mp3lame_encoder::BuildError| e.to_string();
    builder.set_num_channels(1).map_err(text)?;
    builder.set_sample_rate(speech.sample_rate).map_err(text)?;
    builder.set_brate(Bitrate::Kbps64).map_err(text)?;
    builder.set_quality(Quality::Good).map_err(text)?;
    builder.set_to_write_vbr_tag(false).map_err(text)?;
    let mut encoder = builder.build().map_err(text)?;
    let samples = to_i16(&speech.samples);
    let mut out = Vec::with_capacity(mp3lame_encoder::max_required_buffer_size(samples.len()));
    encoder
        .encode_to_vec(MonoPcm(&samples), &mut out)
        .map_err(|e| e.to_string())?;
    out.reserve(7200);
    encoder
        .flush_to_vec::<FlushNoGap>(&mut out)
        .map_err(|e| e.to_string())?;
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(seconds: f32) -> Speech {
        let samples = (0..(48_000.0 * seconds) as usize)
            .map(|i| (i as f32 * 440.0 * std::f32::consts::TAU / 48_000.0).sin() * 0.4)
            .collect();
        Speech {
            samples,
            sample_rate: 48_000,
        }
    }

    #[test]
    fn wav_header_matches_its_data() {
        let out = wav(&tone(0.5));
        assert_eq!(&out[..4], b"RIFF");
        assert_eq!(out.len(), 44 + 24_000 * 2);
        assert_eq!(out[40..44], 48_000u32.to_le_bytes());
    }

    #[test]
    fn mp3_is_bare_frames_at_64_kbps() {
        let out = mp3(&tone(10.0)).unwrap();
        assert_eq!((out[0], out[1] & 0xe0), (0xff, 0xe0));
        assert!((78_000..86_000).contains(&out.len()), "{}", out.len());
        assert!(!out.windows(4).any(|w| w == b"Xing" || w == b"Info"));
        if let Some(path) = std::env::var_os("MP3_OUT") {
            std::fs::write(path, [out.clone(), out].concat()).unwrap();
        }
    }
}
