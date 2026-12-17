//! Faster or slower speech at the same pitch, for exported MP3 files: a port of
//! src/services/tts/timeStretch.ts, itself the speed change of Sonic
//! (Copyright 2010 Bill Cox, Apache-2.0, https://github.com/waywardgeek/sonic).
//!
//! Sonic measures the voice's pitch period and works one period at a time.
//! Speeding up cross-fades two periods into one; slowing down repeats a period
//! the same way. Between those steps the input is copied as is.

const MIN_PITCH_HZ: u32 = 65;
const MAX_PITCH_HZ: u32 = 400;
const AMDF_HZ: u32 = 4000;

struct Amdf {
    min_diff: f32,
    max_diff: f32,
}

impl Amdf {
    /// The period whose samples differ least from the next period's.
    fn best(&mut self, buffer: &[f32], start: usize, lo: usize, hi: usize) -> usize {
        let mut best = 0;
        let mut worst = 0;
        for period in lo..=hi {
            let diff: f32 = (0..period)
                .map(|i| (buffer[start + i] - buffer[start + period + i]).abs())
                .sum();
            let average = diff / period as f32;
            if best == 0 || average < self.min_diff {
                self.min_diff = average;
                best = period;
            }
            if worst == 0 || average > self.max_diff {
                self.max_diff = average;
                worst = period;
            }
        }
        best
    }
}

/// `tempo` above 1 makes the speech shorter.
pub fn stretch(input: &[f32], sample_rate: u32, tempo: f32) -> Vec<f32> {
    let min_period = (sample_rate / MAX_PITCH_HZ) as usize;
    let max_period = (sample_rate / MIN_PITCH_HZ) as usize;
    let max_required = 2 * max_period;
    if !(tempo > 0.0) || tempo == 1.0 || input.len() < max_required {
        return input.to_vec();
    }

    // Trailing silence lets the last periods be processed (Sonic's flush).
    let mut samples = input.to_vec();
    samples.resize(input.len() + 2 * max_required, 0.0);
    let skip = ((sample_rate / AMDF_HZ) as usize).max(1);
    let mut decimated = vec![0.0f32; max_required / skip];
    let mut amdf = Amdf {
        min_diff: 0.0,
        max_diff: 0.0,
    };
    let mut prev_period = 0usize;
    let mut prev_min_diff = 0.0f32;

    let mut find_period = |samples: &[f32], pos: usize, amdf: &mut Amdf| -> usize {
        let period = if skip == 1 {
            amdf.best(samples, pos, min_period, max_period)
        } else {
            for (i, slot) in decimated.iter_mut().enumerate() {
                let start = pos + i * skip;
                *slot = samples[start..start + skip].iter().sum::<f32>() / skip as f32;
            }
            let coarse = skip * amdf.best(&decimated, 0, min_period / skip, max_period / skip);
            amdf.best(
                samples,
                pos,
                min_period.max(coarse.saturating_sub(4 * skip)),
                max_period.min(coarse + 4 * skip),
            )
        };
        // At the abrupt end of a voiced sound the new estimate can be noise;
        // keep the previous period unless this one matched about as well.
        let keep_prev = amdf.min_diff != 0.0
            && prev_period != 0
            && amdf.max_diff <= amdf.min_diff * 3.0
            && amdf.min_diff * 2.0 > prev_min_diff * 3.0;
        let chosen = if keep_prev { prev_period } else { period };
        prev_min_diff = amdf.min_diff;
        prev_period = period;
        chosen
    };

    let mut out: Vec<f32> =
        Vec::with_capacity((samples.len() as f32 / tempo).ceil() as usize + max_required);
    let cross_fade =
        |out: &mut Vec<f32>, samples: &[f32], length: usize, fade_out: usize, fade_in: usize| {
            for t in 0..length {
                out.push(
                    (samples[fade_out + t] * (length - t) as f32 + samples[fade_in + t] * t as f32)
                        / length as f32,
                );
            }
        };

    let mut pos = 0usize;
    let mut copy_left = 0usize;
    let mut end: Option<usize> = None;
    while pos + max_required <= samples.len() {
        // Once less than two periods of real input are left, the output ends
        // after what it holds plus that rest at the tempo.
        if end.is_none() && pos + max_required > input.len() {
            end = Some(out.len() + ((input.len() - pos) as f32 / tempo).round() as usize);
        }
        if copy_left > 0 {
            let length = copy_left.min(max_required);
            out.extend_from_slice(&samples[pos..pos + length]);
            pos += length;
            copy_left -= length;
            continue;
        }
        let period = find_period(&samples, pos, &mut amdf);
        if tempo > 1.0 {
            // Two periods become one; from 2x on only part of it is kept.
            let mut length = period;
            if tempo >= 2.0 {
                length = ((period as f32 / (tempo - 1.0)) as usize).max(1);
            } else {
                copy_left = (period as f32 * (2.0 - tempo) / (tempo - 1.0)) as usize;
            }
            cross_fade(&mut out, &samples, length, pos, pos + period);
            pos += period + length;
        } else {
            // One period becomes two: copied, then cross-faded into itself.
            let mut length = period;
            if tempo < 0.5 {
                length = ((period as f32 * tempo / (1.0 - tempo)) as usize).max(1);
            } else {
                copy_left = (period as f32 * (2.0 * tempo - 1.0) / (1.0 - tempo)) as usize;
            }
            out.extend_from_slice(&samples[pos..pos + period]);
            cross_fade(&mut out, &samples, length, pos + period, pos);
            pos += length;
        }
    }
    out.truncate(end.unwrap_or(out.len()).min(out.len()));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn voice(seconds: f32, rate: u32) -> Vec<f32> {
        (0..(seconds * rate as f32) as usize)
            .map(|i| {
                let t = i as f32 / rate as f32;
                (t * 150.0 * std::f32::consts::TAU).sin() * 0.5
                    + (t * 300.0 * std::f32::consts::TAU).sin() * 0.2
            })
            .collect()
    }

    #[test]
    fn faster_is_shorter_and_slower_is_longer() {
        let rate = 24000;
        let input = voice(2.0, rate);
        for tempo in [0.8f32, 1.25, 1.5, 2.0] {
            let out = stretch(&input, rate, tempo);
            let wanted = input.len() as f32 / tempo;
            let off = (out.len() as f32 - wanted).abs() / wanted;
            assert!(
                off < 0.03,
                "tempo {tempo}: {} samples, wanted {wanted}",
                out.len()
            );
            assert!(out.iter().all(|s| s.abs() <= 1.0));
        }
    }

    #[test]
    fn normal_speed_and_short_sounds_stay_as_they_are() {
        let input = voice(1.0, 24000);
        assert_eq!(stretch(&input, 24000, 1.0), input);
        assert_eq!(stretch(&input[..100], 24000, 1.5), input[..100].to_vec());
    }
}
