//! Text for ZeroTTS: cut into lengths it can say and turned into token ids. A
//! port of `zerotts/chunking.py` and `zerotts/tokenizer.py` (MIT).

use std::collections::HashMap;
use std::path::Path;

use sea_g2p_rs::lang::vi::Normalizer;
use unicode_normalization::UnicodeNormalization;

use crate::text::{split_after, Gap};

/// About 15 seconds of speech.
const MAX_CHARS: usize = 225;
const BOS: i32 = 1;
const END_OF_TEXT: i32 = 2;
const MAX_TOKENS: usize = 512;

/// What the model says in one go, with the pause after each.
pub fn segments(normalizer: &Normalizer, text: &str) -> Vec<(String, Gap)> {
    let mut packed: Vec<String> = Vec::new();
    for line in text.lines() {
        let line: String = line.nfc().collect();
        let line = line.replace(';', ",");
        let line = line.trim();
        if !line.chars().any(char::is_alphanumeric) {
            continue;
        }
        // A new line is a stop, unless its mark already says so.
        let line = match line.chars().last() {
            Some(end) if ".!?…,:—–-\"”’')]}".contains(end) => line.to_string(),
            _ => format!("{line}."),
        };
        for sentence in split_after(&line, &['.', '!', '?', '…']) {
            for atom in atoms(&spell_out(normalizer, &sentence)) {
                match packed.last_mut() {
                    Some(open) if length(open) + 1 + length(&atom) <= MAX_CHARS => {
                        open.push(' ');
                        open.push_str(&atom);
                    }
                    _ => packed.push(atom),
                }
            }
        }
    }
    packed
        .iter()
        .filter_map(|segment| {
            let ends = segment
                .trim_end_matches(|c: char| "\"'”’»)]".contains(c))
                .ends_with(['.', '!', '?', '…']);
            let gap = if ends { Gap::Sentence } else { Gap::Minor };
            Some((clean(segment)?, gap))
        })
        .collect()
}

fn length(text: &str) -> usize {
    text.chars().count()
}

/// Numbers, dates and units in words. The rest of the text is left alone: the
/// model reads names better with their capitals.
fn spell_out(normalizer: &Normalizer, sentence: &str) -> String {
    if !sentence.chars().any(|c| c.is_ascii_digit()) {
        return sentence.to_string();
    }
    let spoken = normalizer.normalize(sentence, true);
    let mut letters = spoken.chars();
    match letters.next() {
        Some(first) => first.to_uppercase().chain(letters).collect(),
        None => sentence.to_string(),
    }
}

/// Nothing longer than MAX_CHARS: cut at commas, then between words, then
/// anywhere.
fn atoms(text: &str) -> Vec<String> {
    if length(text) <= MAX_CHARS {
        return vec![text.to_string()];
    }
    let parts = split_after(text, &[',']);
    if parts.len() > 1 {
        return parts.iter().flat_map(|part| atoms(part)).collect();
    }
    let mut found: Vec<String> = Vec::new();
    for word in text.split_whitespace() {
        match found.last_mut() {
            Some(open) if length(open) + 1 + length(word) <= MAX_CHARS => {
                open.push(' ');
                open.push_str(word);
            }
            _ => {
                let letters: Vec<char> = word.chars().collect();
                found.extend(letters.chunks(MAX_CHARS).map(|c| c.iter().collect()));
            }
        }
    }
    found
}

/// Inside a segment only marks the model knows how to voice; one stop at its
/// end. None when nothing is left to say.
fn clean(segment: &str) -> Option<String> {
    let is_word = |c: char| c.is_alphanumeric() || c == '_';
    let end = segment.rfind(is_word)?;
    let end = end + segment[end..].chars().next()?.len_utf8();
    let (core, tail) = segment.split_at(end);
    let stop = tail
        .trim_end()
        .chars()
        .last()
        .filter(|c| ".!?".contains(*c))
        .unwrap_or('.');

    let mut out = String::with_capacity(core.len() + 1);
    // A pause is written once the next word is known.
    let (mut comma, mut space) = (false, false);
    for c in core.chars() {
        if c.is_whitespace() {
            space = true;
        } else if c == ',' || !(is_word(c) || "-/.:?@!\"'%".contains(c)) {
            comma = true;
        } else {
            if comma && !out.is_empty() {
                out.push_str(", ");
            } else if space && !out.is_empty() {
                out.push(' ');
            }
            (comma, space) = (false, false);
            out.push(c);
        }
    }
    (!out.is_empty()).then(|| {
        out.push(stop);
        out
    })
}
