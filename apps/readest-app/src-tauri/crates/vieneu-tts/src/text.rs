//! Cuts text to lengths the Nano model can say in one go, and puts the spoken
//! pieces back together with natural pauses.

/// The pause after a piece.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Gap {
    None,
    /// Inside a sentence.
    Minor,
    Sentence,
    Paragraph,
}

impl Gap {
    fn seconds(self) -> f64 {
        match self {
            Gap::None => 0.0,
            Gap::Minor => 0.3,
            Gap::Sentence => 0.5,
            Gap::Paragraph => 0.7,
        }
    }
}

const MAX_CHARS: usize = 140;
/// A remainder this short is said along rather than on its own.
const SLACK: usize = 15;
/// Quieter than this is silence (-45 dB).
const SILENCE: f32 = 0.005_623_413;
const EDGE_SECONDS: f64 = 0.04;
const FADE_SECONDS: f64 = 0.015;

/// Cuts one normalized paragraph. Sentences stay whole when they fit; longer
/// ones are cut at commas, and only then between words.
pub fn pieces(paragraph: &str) -> Vec<(String, Gap)> {
    let mut pieces: Vec<String> = Vec::new();
    let mut open = String::new();
    for sentence in split_after(paragraph, &['.', '!', '?', '…']) {
        if sentence.chars().count() <= MAX_CHARS + SLACK {
            push(&mut pieces, &mut open, &sentence);
            continue;
        }
        close(&mut pieces, &mut open);
        for part in split_after(&sentence, &[',', ';', ':']) {
            if part.chars().count() <= MAX_CHARS + SLACK {
                push(&mut pieces, &mut open, &part);
            } else {
                for word in part.split_whitespace() {
                    push(&mut pieces, &mut open, word);
                }
            }
        }
        close(&mut pieces, &mut open);
    }
    close(&mut pieces, &mut open);
    let last = pieces.len().saturating_sub(1);
    pieces
        .into_iter()
        .enumerate()
        .map(|(i, piece)| {
            let end = piece.chars().last().unwrap_or(' ');
            let gap = if i == last {
                Gap::Paragraph
            } else if ".!?…".contains(end) {
                Gap::Sentence
            } else {
                Gap::Minor
            };
            // The model expects every piece to end in punctuation.
            let piece = if ".!?…,;:".contains(end) {
                piece
            } else if i == last {
                piece + "."
            } else {
                piece + ","
            };
            (piece, gap)
        })
        .collect()
}

fn push(pieces: &mut Vec<String>, open: &mut String, part: &str) {
    let (have, more) = (open.chars().count(), part.chars().count());
    let limit = if more < SLACK {
        MAX_CHARS + SLACK
    } else {
        MAX_CHARS
    };
    if have > 0 && have + 1 + more > limit {
        close(pieces, open);
    }
    if !open.is_empty() {
        open.push(' ');
    }
    open.push_str(part);
}

fn close(pieces: &mut Vec<String>, open: &mut String) {
    if !open.is_empty() {
        pieces.push(std::mem::take(open));
    }
}

/// Cuts after a mark that a space follows, so "3.5" stays whole.
pub(crate) fn split_after(text: &str, marks: &[char]) -> Vec<String> {
    let mut parts = vec![String::new()];
    let mut marked = false;
    for c in text.chars() {
        if marked && c.is_whitespace() {
            parts.push(String::new());
            marked = false;
            continue;
        }
        // A closing quote belongs to the sentence it ends.
        marked = marks.contains(&c) || (marked && "\"'”’»)]".contains(c));
        parts.last_mut().unwrap().push(c);
    }
    parts
        .into_iter()
        .map(|part| part.trim().to_string())
        .filter(|part| !part.is_empty())
        .collect()
}

/// Samples of silence at the start and the end; all of it at the start when
/// nothing is heard.
fn silence(wave: &[f32], rate: u32) -> (usize, usize) {
    let window = (rate as usize / 100).max(1);
    let heard =
        |chunk: &[f32]| chunk.iter().map(|s| s.abs()).sum::<f32>() / window as f32 > SILENCE;
    let chunks = || wave.chunks_exact(window);
    match (chunks().position(heard), chunks().rposition(heard)) {
        (Some(first), Some(last)) => (first * window, wave.len() - (last + 1) * window),
        _ => (wave.len(), 0),
    }
}

/// Drops the model's own silence at both ends and softens the cuts.
pub fn trim_and_fade(wave: &[f32], rate: u32) -> Vec<f32> {
    let (lead, tail) = silence(wave, rate);
    let keep = (EDGE_SECONDS * f64::from(rate)) as usize;
    let end = wave.len() - tail.saturating_sub(keep);
    let mut out = wave[lead.saturating_sub(keep).min(end)..end].to_vec();
    let fade = ((FADE_SECONDS * f64::from(rate)) as usize).min(out.len() / 2);
    let length = out.len();
    for i in 0..fade {
        let turn = std::f32::consts::PI * i as f32 / (fade.max(2) - 1) as f32;
        let gain = 0.5 - 0.5 * turn.cos();
        out[i] *= gain;
        out[length - 1 - i] *= gain;
    }
    out
}

/// Appends `next` after a pause of at least `gap`, counting the silence that
/// is already there.
pub fn join(wave: &mut Vec<f32>, next: &[f32], gap: Gap, rate: u32) {
    if !wave.is_empty() {
        let tail = silence(wave, rate).1;
        let lead = silence(next, rate).0;
        let wanted = (gap.seconds() * f64::from(rate)) as usize;
        let pause = wanted.saturating_sub(tail + lead);
        wave.resize(wave.len() + pause, 0.0);
    }
    wave.extend_from_slice(next);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn texts(paragraph: &str) -> Vec<String> {
        pieces(paragraph).into_iter().map(|p| p.0).collect()
    }

    #[test]
    fn packs_short_sentences_together() {
        assert_eq!(
            texts("Xin chào. Bạn khỏe không?"),
            ["Xin chào. Bạn khỏe không?"]
        );
        assert_eq!(texts("xin chào"), ["xin chào."]);
        assert!(texts("  ").is_empty());
    }

    #[test]
    fn cuts_long_text_at_sentences_then_commas_then_words() {
        let sentence = "Con tàu chậm rãi rời bến trong màn sương sớm còn đọng trên mặt sông rộng.";
        let found = pieces(&[sentence; 3].join(" "));
        assert_eq!(found.len(), 3);
        assert_eq!(found[0].1, Gap::Sentence);
        assert_eq!(found[2].1, Gap::Paragraph);

        let commas = ["một hai ba bốn năm sáu bảy tám chín mười"; 8].join(", ") + ".";
        let found = pieces(&commas);
        assert!(found.len() > 1);
        assert!(found[0].0.ends_with(',') && found[0].1 == Gap::Minor);

        let endless = "chữ ".repeat(120);
        let found = pieces(&endless);
        assert!(found
            .iter()
            .all(|p| p.0.chars().count() <= MAX_CHARS + SLACK + 1));
        let words: usize = found.iter().map(|p| p.0.split_whitespace().count()).sum();
        assert_eq!(words, 120);
    }

    #[test]
    fn keeps_numbers_and_quotes_whole() {
        assert_eq!(
            split_after("Dài 3.5 mét. Hết", &['.']),
            ["Dài 3.5 mét.", "Hết"]
        );
        assert_eq!(split_after("“Đi!” Anh nói", &['!']), ["“Đi!”", "Anh nói"]);
    }

    #[test]
    fn trims_and_pauses() {
        let rate = 1000;
        let mut wave = vec![0.0; 300];
        wave.extend(vec![0.5; 200]);
        wave.extend(vec![0.0; 300]);
        let cut = trim_and_fade(&wave, rate);
        assert_eq!(cut.len(), 200 + 2 * 40);
        assert!(cut[0].abs() < 1e-6 && cut[cut.len() - 1].abs() < 1e-6);
        assert!(trim_and_fade(&[0.0; 50], rate).len() <= 50);

        let mut joined = cut.clone();
        join(&mut joined, &cut, Gap::Sentence, rate);
        // 500 ms between the words, the 40 ms kept on each side included.
        assert_eq!(joined.len(), 200 + 200 + 500 + 2 * 40);
    }
}
