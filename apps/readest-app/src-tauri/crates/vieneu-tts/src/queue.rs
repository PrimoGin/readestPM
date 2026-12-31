//! Books waiting to become MP3 files. Each job is a folder with its text, so a
//! job needs neither the book nor the screen; a stopped one goes on with the
//! next piece of text.

use std::collections::HashMap;
use std::fs::{self, File, OpenOptions};
use std::io::{Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Instant;

use serde::{Deserialize, Serialize};

use crate::breath;
use crate::install::Model;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Chapter {
    /// Place in the whole book, from 1.
    pub number: u32,
    pub title: String,
    /// Chapters in a row with the same name share one file.
    pub file_name: String,
    /// What a music player calls a shared file.
    #[serde(default)]
    pub file_title: Option<String>,
    /// Read one after the other.
    pub texts: Vec<String>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Job {
    pub book_hash: String,
    pub title: String,
    pub author: String,
    /// Folder under the phone's Music folder.
    pub folder: String,
    pub model: Model,
    pub voice: String,
    /// Write names and cover into the files.
    pub tags: bool,
    /// How fast the files are read; 1 in jobs from before 1.4.5.
    #[serde(default = "normal_speed")]
    pub speed: f32,
    /// The light voice with fewer steps; false in jobs from before 1.4.7.
    #[serde(default)]
    pub fast: bool,
    /// What the export screen expected the job to take, in seconds; none
    /// before the phone had a pace, and in jobs from before 1.4.8.
    #[serde(default)]
    pub expected_seconds: Option<f64>,
    /// All chapters in one file of this name; only in jobs from before 1.1.
    #[serde(default)]
    pub single_file: Option<String>,
    pub chapters: Vec<Chapter>,
}

/// The share of the usual time a fast export takes (6 steps of 8, measured
/// on a test machine). The pace is kept as for a usual export.
pub const FAST_SHARE: f64 = 0.77;

fn time_share(job: &Job) -> f64 {
    if job.fast && job.model == Model::Nano {
        FAST_SHARE
    } else {
        1.0
    }
}

fn normal_speed() -> f32 {
    1.0
}

impl Job {
    fn file_of(&self, chapter: usize) -> Option<&String> {
        let chapter = self.chapters.get(chapter)?;
        Some(self.single_file.as_ref().unwrap_or(&chapter.file_name))
    }
}

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
struct Progress {
    chapter: usize,
    text: usize,
    /// Length of the unfinished file.
    bytes: u64,
    error: Option<String>,
    /// Time spent reading this job, pauses left out.
    seconds: f64,
}

impl Progress {
    /// The unfinished file is not there. When all of it was read it had been
    /// published; otherwise it is read again from its first chapter.
    fn lost_audio(&mut self, job: &Job) {
        let name = job.file_of(self.chapter);
        let read = job
            .chapters
            .get(self.chapter)
            .is_none_or(|c| self.text >= c.texts.len());
        if read && job.file_of(self.chapter + 1) != name {
            self.chapter += 1;
        } else {
            while self.chapter > 0 && job.file_of(self.chapter - 1) == name {
                self.chapter -= 1;
            }
        }
        self.text = 0;
        self.bytes = 0;
    }
}

/// What a list of jobs shows.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub id: String,
    pub book_hash: String,
    pub title: String,
    pub folder: String,
    pub model: Model,
    pub voice: String,
    pub chapters: usize,
    pub first_number: u32,
    pub last_number: u32,
    /// Chapters finished, and 0..=1 of all the text.
    pub done_chapters: usize,
    /// Share of the words read, so it moves with `seconds_left`.
    pub progress: f64,
    /// Words not read yet.
    pub words_left: usize,
    /// How long the rest takes at the pace this phone showed; none before
    /// the model has read for a while.
    pub seconds_left: Option<f64>,
    /// Time spent reading so far, or all of it once done.
    pub seconds_spent: f64,
    /// What the export screen expected, to compare with once done.
    pub expected_seconds: Option<f64>,
    pub done: bool,
    /// Being read right now.
    pub active: bool,
    pub error: Option<String>,
}

/// What the queue needs from the outside.
pub trait Studio {
    /// MP3 frames; empty when there is nothing to say.
    /// `speed` times as fast as the voice reads, at the same pitch; `fast`
    /// trades some of the light voice's sound for time.
    fn speak(
        &self,
        model: Model,
        voice: &str,
        text: &str,
        speed: f32,
        fast: bool,
    ) -> Result<Vec<u8>, String>;
    /// Moves a finished file to where the listener finds it.
    fn publish(&self, file: &Path, name: &str, folder: &str) -> Result<(), String>;
    fn changed(&self);
}

pub struct Queue {
    dir: PathBuf,
    running: AtomicBool,
    stop: AtomicBool,
    /// Someone called `begin` since the run last looked for a job.
    asked: AtomicBool,
    active: Mutex<Option<String>>,
    paces: Mutex<HashMap<Model, Pace>>,
    /// The pace of the job being read, since it was last started: steadier
    /// for its own time left than what earlier exports left behind.
    run_pace: Mutex<Option<(String, Pace)>>,
    /// The highest number given to a job since the app started. A number is
    /// not given twice: the reader may still hold the job that had it.
    last_id: Mutex<u64>,
    /// What `list` shows of each job without its text, which for a whole
    /// novel takes long to read and count and never changes.
    outlines: Mutex<HashMap<String, Arc<Outline>>>,
}

/// A job without its text: the words of each piece instead, by chapter.
struct Outline {
    job: Job,
    words: Vec<Vec<usize>>,
}

impl Outline {
    fn of(mut job: Job) -> Self {
        let words = job
            .chapters
            .iter_mut()
            .map(|c| {
                std::mem::take(&mut c.texts)
                    .iter()
                    .map(|t| count_words(t))
                    .collect()
            })
            .collect();
        Self { job, words }
    }
}

/// Words read and the seconds they took, of the latest stretch of reading.
#[derive(Clone, Copy, Default, Serialize, Deserialize)]
struct Pace {
    words: f64,
    seconds: f64,
}

impl Pace {
    /// How much reading the pace follows: newer reading counts, older fades.
    const WINDOW_SECONDS: f64 = 1800.0;
    /// Less than this says little.
    const MIN_SECONDS: f64 = 20.0;

    fn add(&mut self, words: usize, seconds: f64) {
        self.words += words as f64;
        self.seconds += seconds;
        if self.seconds > Self::WINDOW_SECONDS {
            let keep = Self::WINDOW_SECONDS / self.seconds;
            self.words *= keep;
            self.seconds *= keep;
        }
    }

    fn words_per_second(&self) -> Option<f64> {
        (self.seconds >= Self::MIN_SECONDS && self.words > 0.0).then(|| self.words / self.seconds)
    }
}

/// Counted like the app counts a chapter's words.
pub fn count_words(text: &str) -> usize {
    let in_word = |c: char| c.is_alphanumeric() || ('\u{300}'..='\u{36f}').contains(&c);
    text.split(|c| !in_word(c))
        .filter(|w| !w.is_empty())
        .count()
}

const JOB: &str = "job.json";
const PROGRESS: &str = "progress.json";
const AUDIO: &str = "audio.mp3";
const COVER: &str = "cover";
const MAX_COVER_BYTES: u64 = 3_000_000;
/// Not a job: no digits in its name.
const PACES: &str = "paces.json";
/// There while the queue should be reading: started and neither paused nor
/// finished. Still there after a restart means the app was closed under it.
const GOING: &str = "going";

impl Queue {
    pub fn new(dir: PathBuf) -> Self {
        let paces = read_json(&dir.join(PACES)).unwrap_or_default();
        Self {
            dir,
            running: AtomicBool::new(false),
            stop: AtomicBool::new(false),
            asked: AtomicBool::new(false),
            active: Mutex::new(None),
            paces: Mutex::new(paces),
            run_pace: Mutex::new(None),
            last_id: Mutex::new(0),
            outlines: Mutex::default(),
        }
    }

    /// Words a second each model read on this phone, for those that read long
    /// enough to tell.
    pub fn speeds(&self) -> HashMap<Model, f64> {
        self.paces()
            .iter()
            .filter_map(|(model, pace)| Some((*model, pace.words_per_second()?)))
            .collect()
    }

    fn note_pace(&self, model: Model, words: usize, seconds: f64) {
        let mut paces = self.paces();
        paces.entry(model).or_default().add(words, seconds);
        if fs::create_dir_all(&self.dir).is_ok() {
            let _ = write_json(&self.dir.join(PACES), &*paces);
        }
    }

    pub fn is_running(&self) -> bool {
        self.running.load(Ordering::SeqCst) && !self.stop.load(Ordering::SeqCst)
    }

    pub fn add(&self, job: &Job, cover: Option<&Path>) -> Result<(), String> {
        if job.chapters.iter().all(|c| c.texts.is_empty()) {
            return Err("no text to read".into());
        }
        // Names sort in the order the jobs came.
        let id = {
            let mut last = self.last_id.lock().unwrap_or_else(PoisonError::into_inner);
            let listed = self.ids().last().and_then(|id| id.parse::<u64>().ok());
            *last = listed.unwrap_or(0).max(*last) + 1;
            format!("{:08}", *last)
        };
        // Complete before it shows up under its name.
        let draft = self.dir.join(format!("{id}.new"));
        let _ = fs::remove_dir_all(&draft);
        fs::create_dir_all(&draft).map_err(text)?;
        write_json(&draft.join(JOB), job)?;
        if let Some(cover) = cover {
            let small = cover.metadata().is_ok_and(|m| m.len() <= MAX_COVER_BYTES);
            if small {
                // The audio matters more than its picture.
                let _ = fs::copy(cover, draft.join(COVER));
            }
        }
        fs::rename(&draft, self.dir.join(id)).map_err(text)
    }

    pub fn remove(&self, id: &str) -> Result<(), String> {
        if !self.ids().iter().any(|known| known == id) {
            return Ok(());
        }
        self.outline_slot().remove(id);
        // The reader notices the missing folder after its piece of text.
        fs::remove_dir_all(self.dir.join(id)).map_err(text)
    }

    pub fn list(&self) -> Vec<Entry> {
        let active = self.active().clone();
        let speeds = self.speeds();
        let run_pace = self.run_pace_slot().clone();
        self.ids()
            .into_iter()
            .filter_map(|id| {
                let dir = self.dir.join(&id);
                let outline = self.outline(&id)?;
                let Outline { job, words } = &*outline;
                let progress: Progress = read_json(&dir.join(PROGRESS)).unwrap_or_default();
                let total_words: usize = words.iter().flatten().sum();
                let done = progress.chapter >= job.chapters.len();
                let words_left: usize = words
                    .iter()
                    .enumerate()
                    .skip(progress.chapter)
                    .flat_map(|(i, c)| {
                        let from = if i == progress.chapter {
                            progress.text
                        } else {
                            0
                        };
                        c.iter().skip(from)
                    })
                    .sum();
                let own = run_pace
                    .as_ref()
                    .filter(|(run, _)| *run == id)
                    .and_then(|(_, pace)| pace.words_per_second());
                let seconds_left = own
                    .or_else(|| speeds.get(&job.model).copied())
                    .map(|speed| words_left as f64 / speed * time_share(job));
                let words_read = total_words.saturating_sub(words_left);
                Some(Entry {
                    active: active.as_ref() == Some(&id) && !done,
                    id,
                    book_hash: job.book_hash.clone(),
                    title: job.title.clone(),
                    folder: job.folder.clone(),
                    model: job.model,
                    voice: job.voice.clone(),
                    chapters: job.chapters.len(),
                    first_number: job.chapters.first().map_or(0, |c| c.number),
                    last_number: job.chapters.last().map_or(0, |c| c.number),
                    done_chapters: progress.chapter,
                    progress: if done {
                        1.0
                    } else {
                        words_read as f64 / total_words.max(1) as f64
                    },
                    words_left,
                    seconds_left,
                    seconds_spent: progress.seconds,
                    expected_seconds: job.expected_seconds,
                    done,
                    error: progress.error,
                })
            })
            .collect()
    }

    fn outline(&self, id: &str) -> Option<Arc<Outline>> {
        if let Some(known) = self.outline_slot().get(id) {
            return Some(known.clone());
        }
        let job: Job = read_json(&self.dir.join(id).join(JOB))?;
        let outline = Arc::new(Outline::of(job));
        self.outline_slot().insert(id.into(), outline.clone());
        Some(outline)
    }

    /// Stops after the piece of text being read.
    pub fn pause(&self) {
        self.stop.store(true, Ordering::SeqCst);
        self.going(false);
    }

    /// Someone paused it, though a piece of text may still be read.
    pub fn is_pausing(&self) -> bool {
        self.stop.load(Ordering::SeqCst)
    }

    /// Takes the right to call `run`; false when it already runs. Undoes a
    /// pause that has not taken effect yet.
    pub fn begin(&self) -> bool {
        self.stop.store(false, Ordering::SeqCst);
        self.going(true);
        self.asked.store(true, Ordering::SeqCst);
        !self.running.swap(true, Ordering::SeqCst)
    }

    /// The queue was reading when the app was closed, by the phone rather
    /// than by a pause, and has text left that did not fail.
    pub fn was_cut_off(&self) -> bool {
        !self.running.load(Ordering::SeqCst)
            && self.dir.join(GOING).exists()
            && self
                .list()
                .iter()
                .find(|entry| !entry.done)
                .is_some_and(|entry| entry.error.is_none())
    }

    fn going(&self, on: bool) {
        let mark = self.dir.join(GOING);
        if !on {
            let _ = fs::remove_file(mark);
        } else if fs::create_dir_all(&self.dir).is_ok() {
            let _ = fs::write(mark, b"");
        }
    }

    /// Reads job after job until none is left or someone pauses. A job that
    /// fails keeps its place and its reason, and the queue stops there.
    pub fn run(&self, studio: &impl Studio) {
        struct Finish<'a>(&'a Queue);
        impl Drop for Finish<'_> {
            fn drop(&mut self) {
                *self.0.active() = None;
                self.0.running.store(false, Ordering::SeqCst);
            }
        }
        loop {
            let finish = Finish(self);
            loop {
                self.asked.store(false, Ordering::SeqCst);
                if self.stop.load(Ordering::SeqCst) {
                    break;
                }
                let Some(next) = self.list().into_iter().find(|entry| !entry.done) else {
                    // All read: nothing to go on with after a restart.
                    self.going(false);
                    break;
                };
                *self.active() = Some(next.id.clone());
                studio.changed();
                let dir = self.dir.join(&next.id);
                if let Err(error) = self.read(&dir, studio) {
                    // Gone because the listener removed it: not a failure.
                    if !dir.is_dir() {
                        continue;
                    }
                    // Only a start from here on means to try it again.
                    self.asked.store(false, Ordering::SeqCst);
                    let mut progress: Progress = read_json(&dir.join(PROGRESS)).unwrap_or_default();
                    progress.error = Some(error);
                    let _ = write_json(&dir.join(PROGRESS), &progress);
                    // Waits for the listener rather than failing again.
                    self.going(false);
                    break;
                }
            }
            drop(finish);
            // Started again while this was ending, when `begin` still saw it
            // running: a job may have come after the last look.
            if !self.asked.load(Ordering::SeqCst) || self.running.swap(true, Ordering::SeqCst) {
                break;
            }
            self.going(true);
        }
        studio.changed();
    }

    fn read(&self, dir: &Path, studio: &impl Studio) -> Result<(), String> {
        let job: Job = read_json(&dir.join(JOB)).ok_or("the job cannot be read")?;
        let mut progress: Progress = read_json(&dir.join(PROGRESS)).unwrap_or_default();
        progress.error = None;
        let audio = dir.join(AUDIO);
        // Finished files leave this folder. The app was closed right after one
        // did, or its audio is gone: that file is not here any more.
        if progress.bytes > 0 && !audio.is_file() {
            progress.lost_audio(&job);
            write_json(&dir.join(PROGRESS), &progress)?;
        }
        // The first piece also pays for loading the model.
        let mut warm = false;
        let id = dir.file_name().map(|n| n.to_string_lossy().into_owned());
        *self.run_pace_slot() = id.map(|id| (id, Pace::default()));
        while let Some(chapter) = job.chapters.get(progress.chapter) {
            while let Some(piece) = chapter.texts.get(progress.text) {
                if self.stop.load(Ordering::SeqCst) {
                    return Ok(());
                }
                let begun = Instant::now();
                breath::between_sentences();
                breath::take_rested();
                // The listener may have paused it meanwhile.
                if self.stop.load(Ordering::SeqCst) {
                    return Ok(());
                }
                let start = Instant::now();
                let frames = studio.speak(job.model, &job.voice, piece, job.speed, job.fast)?;
                let took = start.elapsed().saturating_sub(breath::take_rested());
                let took = took.as_secs_f64();
                progress.seconds += begun.elapsed().as_secs_f64();
                if warm {
                    let seconds = took / time_share(&job);
                    self.note_pace(job.model, count_words(piece), seconds);
                    if let Some((_, pace)) = self.run_pace_slot().as_mut() {
                        pace.add(count_words(piece), seconds);
                    }
                }
                warm = true;
                if !dir.is_dir() {
                    return Err("removed".into());
                }
                if !frames.is_empty() {
                    let mut file = open_at(&audio, progress.bytes)?;
                    // Opened on the first sound, so silence leaves no file.
                    if progress.bytes == 0 && job.tags {
                        let tag = tag(&job, chapter, &dir.join(COVER));
                        file.write_all(&tag).map_err(text)?;
                        progress.bytes += tag.len() as u64;
                    }
                    file.write_all(&frames).map_err(text)?;
                    file.sync_data().map_err(text)?;
                    progress.bytes += frames.len() as u64;
                }
                progress.text += 1;
                write_json(&dir.join(PROGRESS), &progress)?;
                studio.changed();
            }
            let name = job.file_of(progress.chapter).unwrap_or(&chapter.file_name);
            let last = job.file_of(progress.chapter + 1) != Some(name);
            let published = progress.bytes > 0 && last;
            if published {
                studio.publish(&audio, name, &job.folder)?;
                progress.bytes = 0;
            }
            progress.chapter += 1;
            progress.text = 0;
            write_json(&dir.join(PROGRESS), &progress)?;
            // Only once it is noted as published: the app may be closed here.
            if published {
                let _ = fs::remove_file(&audio);
            }
            studio.changed();
        }
        Ok(())
    }

    fn ids(&self) -> Vec<String> {
        let mut ids: Vec<String> = fs::read_dir(&self.dir)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|entry| entry.file_name().into_string().ok())
            .filter(|name| name.bytes().all(|b| b.is_ascii_digit()))
            .collect();
        ids.sort();
        ids
    }

    fn outline_slot(&self) -> MutexGuard<'_, HashMap<String, Arc<Outline>>> {
        self.outlines.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn active(&self) -> MutexGuard<'_, Option<String>> {
        self.active.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn paces(&self) -> MutexGuard<'_, HashMap<Model, Pace>> {
        self.paces.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn run_pace_slot(&self) -> MutexGuard<'_, Option<(String, Pace)>> {
        self.run_pace.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Ready to write at `length`, dropping what an interrupted write left after it.
fn open_at(path: &Path, length: u64) -> Result<File, String> {
    let mut file = OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(false)
        .open(path)
        .map_err(text)?;
    file.set_len(length).map_err(text)?;
    file.seek(SeekFrom::End(0)).map_err(text)?;
    Ok(file)
}

fn read_json<T: for<'a> Deserialize<'a>>(path: &Path) -> Option<T> {
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}

/// Never leaves half a file behind.
fn write_json(path: &Path, value: &impl Serialize) -> Result<(), String> {
    let draft = path.with_extension("tmp");
    let bytes = serde_json::to_vec(value).map_err(|e| e.to_string())?;
    fs::write(&draft, bytes).map_err(text)?;
    fs::rename(&draft, path).map_err(text)
}

fn text(error: std::io::Error) -> String {
    error.to_string()
}

/// A minimal ID3v2.3 tag, so music players show names, order and cover.
fn tag(job: &Job, chapter: &Chapter, cover: &Path) -> Vec<u8> {
    fn frame(out: &mut Vec<u8>, id: &[u8; 4], body: &[u8]) {
        out.extend(id);
        out.extend((body.len() as u32).to_be_bytes());
        out.extend([0, 0]);
        out.extend(body);
    }
    let words = |out: &mut Vec<u8>, id: &[u8; 4], value: &str| {
        // UTF-16 with a byte order mark: what every v2.3 player reads.
        let mut body = vec![1, 0xff, 0xfe];
        body.extend(value.encode_utf16().flat_map(u16::to_le_bytes));
        frame(out, id, &body);
    };
    let mut frames = Vec::new();
    let single = job.single_file.is_some();
    let title = match &chapter.file_title {
        _ if single => &job.title,
        Some(shared) => shared,
        None => &chapter.title,
    };
    words(&mut frames, b"TIT2", title);
    words(&mut frames, b"TALB", &job.title);
    if !job.author.is_empty() {
        words(&mut frames, b"TPE1", &job.author);
    }
    if !single {
        words(&mut frames, b"TRCK", &chapter.number.to_string());
    }
    if let Ok(picture) = fs::read(cover) {
        let kind: Option<&[u8]> = match picture.as_slice() {
            [0xff, 0xd8, ..] => Some(b"image/jpeg"),
            [0x89, b'P', b'N', b'G', ..] => Some(b"image/png"),
            _ => None,
        };
        if let Some(kind) = kind {
            // Latin-1, media type, front cover, no description.
            let mut body = vec![0];
            body.extend(kind);
            body.extend([0, 3, 0]);
            body.extend(picture);
            frame(&mut frames, b"APIC", &body);
        }
    }
    let mut out = b"ID3\x03\x00\x00".to_vec();
    // Seven bits per byte.
    let size = frames.len() as u32;
    out.extend([21, 14, 7, 0].map(|shift| (size >> shift & 0x7f) as u8));
    out.extend(frames);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Speaks text as its own bytes and keeps what is published.
    #[derive(Default)]
    struct Fake {
        published: Mutex<Vec<(String, String, Vec<u8>)>>,
        spoken: Mutex<Vec<String>>,
        /// Fails when it comes to this text.
        fails_at: Mutex<Option<String>>,
        pauses_after: Option<(&'static str, *const Queue)>,
    }

    impl Studio for Fake {
        fn speak(&self, _: Model, _: &str, text: &str, _: f32, _: bool) -> Result<Vec<u8>, String> {
            if self.fails_at.lock().unwrap().as_deref() == Some(text) {
                return Err("no voice".into());
            }
            self.spoken.lock().unwrap().push(text.into());
            if let Some((last, queue)) = self.pauses_after {
                if last == text {
                    // SAFETY: the test's queue outlives its run.
                    unsafe { &*queue }.pause();
                }
            }
            Ok(if text == "…" { vec![] } else { text.into() })
        }
        fn publish(&self, file: &Path, name: &str, folder: &str) -> Result<(), String> {
            let bytes = fs::read(file).unwrap();
            let entry = (folder.into(), name.into(), bytes);
            self.published.lock().unwrap().push(entry);
            Ok(())
        }
        fn changed(&self) {}
    }

    fn queue(name: &str) -> Queue {
        let dir = std::env::temp_dir().join(format!("queue-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        Queue::new(dir)
    }

    fn job(title: &str, chapters: &[&[&str]]) -> Job {
        Job {
            book_hash: "h".into(),
            title: title.into(),
            author: "Ai".into(),
            folder: format!("readestPM/{title}"),
            model: Model::Nano,
            voice: "xuan_vinh".into(),
            tags: false,
            speed: 1.0,
            fast: false,
            expected_seconds: None,
            single_file: None,
            chapters: chapters
                .iter()
                .enumerate()
                .map(|(i, texts)| Chapter {
                    number: i as u32 + 12,
                    title: format!("Chương {}", i + 12),
                    file_name: format!("{}.mp3", i + 12),
                    file_title: None,
                    texts: texts.iter().map(|t| t.to_string()).collect(),
                })
                .collect(),
        }
    }

    fn run(queue: &Queue, fake: &Fake) {
        assert!(queue.begin());
        queue.run(fake);
        assert!(!queue.is_running());
    }

    #[test]
    fn reads_all_jobs_in_order() {
        let queue = queue("order");
        queue
            .add(&job("A", &[&["a1", "a2"], &["…"], &["a3"]]), None)
            .unwrap();
        queue.add(&job("B", &[&["b1"]]), None).unwrap();
        let fake = Fake::default();
        run(&queue, &fake);
        let published = fake.published.lock().unwrap();
        let files: Vec<_> = published
            .iter()
            .map(|p| (p.1.as_str(), p.2.as_slice()))
            .collect();
        // The silent chapter leaves no file.
        assert_eq!(
            files,
            [
                ("12.mp3", &b"a1a2"[..]),
                ("14.mp3", b"a3"),
                ("12.mp3", b"b1")
            ]
        );
        assert!(queue
            .list()
            .iter()
            .all(|e| e.done && e.progress == 1.0 && !e.active));
    }

    #[test]
    fn goes_on_where_it_was_paused() {
        let queue = queue("pause");
        queue.add(&job("A", &[&["1", "2", "3"]]), None).unwrap();
        let fake = Fake {
            pauses_after: Some(("2", &queue)),
            ..Fake::default()
        };
        run(&queue, &fake);
        let entry = &queue.list()[0];
        assert!(!entry.done && (entry.progress - 2.0 / 3.0).abs() < 1e-9);
        // An interrupted write left rubbish behind.
        let audio = queue.dir.join("00000001").join(AUDIO);
        OpenOptions::new()
            .append(true)
            .open(&audio)
            .unwrap()
            .write_all(b"xx")
            .unwrap();

        // As after a restart of the app.
        let queue = Queue::new(queue.dir);
        let fake = Fake::default();
        run(&queue, &fake);
        assert_eq!(*fake.spoken.lock().unwrap(), ["3"]);
        assert_eq!(fake.published.lock().unwrap()[0].2, b"123");
    }

    #[test]
    fn a_failure_keeps_its_reason_and_can_be_retried() {
        let queue = queue("fail");
        queue.add(&job("A", &[&["1", "2"]]), None).unwrap();
        queue.add(&job("B", &[&["3"]]), None).unwrap();
        let fake = Fake::default();
        *fake.fails_at.lock().unwrap() = Some("2".into());
        run(&queue, &fake);
        assert_eq!(queue.list()[0].error.as_deref(), Some("no voice"));
        assert!(fake.published.lock().unwrap().is_empty());
        *fake.fails_at.lock().unwrap() = None;
        run(&queue, &fake);
        assert_eq!(fake.published.lock().unwrap().len(), 2);
        assert!(queue.list().iter().all(|e| e.error.is_none()));
    }

    /// The listener adds a book just as the last one is done: at whatever
    /// moment that falls, one of the two runs reads it.
    #[test]
    fn a_job_added_as_the_queue_ends_is_read() {
        for turn in 0..300 {
            let queue = queue("late");
            queue.add(&job("A", &[&["1"]]), None).unwrap();
            assert!(queue.begin());
            std::thread::scope(|scope| {
                scope.spawn(|| queue.run(&Fake::default()));
                while !queue.list().iter().all(|entry| entry.done) {
                    std::thread::yield_now();
                }
                std::thread::sleep(std::time::Duration::from_micros(turn % 60 * 5));
                queue.add(&job("B", &[&["2"]]), None).unwrap();
                if queue.begin() {
                    queue.run(&Fake::default());
                }
            });
            assert!(queue.list().iter().all(|e| e.done), "turn {turn}");
            assert!(!queue.is_running());
        }
    }

    #[test]
    fn a_start_during_a_job_does_not_repeat_its_failure() {
        struct Again<'a>(Fake, &'a Queue);
        impl Studio for Again<'_> {
            fn speak(
                &self,
                m: Model,
                v: &str,
                t: &str,
                s: f32,
                f: bool,
            ) -> Result<Vec<u8>, String> {
                self.0.spoken.lock().unwrap().push(t.into());
                assert!(!self.1.begin());
                self.0.speak(m, v, t, s, f)
            }
            fn publish(&self, file: &Path, name: &str, folder: &str) -> Result<(), String> {
                self.0.publish(file, name, folder)
            }
            fn changed(&self) {}
        }
        let queue = queue("again");
        queue.add(&job("A", &[&["1"]]), None).unwrap();
        let studio = Again(Fake::default(), &queue);
        *studio.0.fails_at.lock().unwrap() = Some("1".into());
        assert!(queue.begin());
        queue.run(&studio);
        assert_eq!(*studio.0.spoken.lock().unwrap(), ["1"]);
        assert_eq!(queue.list()[0].error.as_deref(), Some("no voice"));
    }

    #[test]
    fn one_file_holds_all_chapters_and_the_tag() {
        let queue = queue("single");
        let cover = std::env::temp_dir().join(format!("cover-{}", std::process::id()));
        fs::write(&cover, [0xff, 0xd8, 7, 7]).unwrap();
        let mut job = job("Bến Đêm", &[&["1"], &["2"]]);
        job.tags = true;
        job.single_file = Some("Bến Đêm.mp3".into());
        queue.add(&job, Some(&cover)).unwrap();
        let fake = Fake::default();
        run(&queue, &fake);
        let published = fake.published.lock().unwrap();
        assert_eq!(published.len(), 1);
        let bytes = &published[0].2;
        assert!(bytes.starts_with(b"ID3\x03") && bytes.ends_with(b"12"));
        let size = bytes[6..10].iter().fold(0, |n, b| n << 7 | *b as usize);
        assert_eq!(size + 10 + 2, bytes.len());
        assert!(bytes.windows(4).any(|w| w == b"APIC"));
    }

    #[test]
    fn chapters_share_files_in_groups_across_a_pause() {
        let queue = queue("groups");
        let mut job = job("A", &[&["1"], &["2"], &["3"], &["…"], &["5"]]);
        job.tags = true;
        for (i, chapter) in job.chapters.iter_mut().enumerate() {
            chapter.file_name = format!("nhóm {}.mp3", i / 2 + 1);
            chapter.file_title = Some(format!("Nhóm {}", i / 2 + 1));
        }
        queue.add(&job, None).unwrap();
        let fake = Fake {
            pauses_after: Some(("1", &queue)),
            ..Fake::default()
        };
        run(&queue, &fake);
        assert!(fake.published.lock().unwrap().is_empty());
        let fake = Fake::default();
        run(&queue, &fake);
        let published = fake.published.lock().unwrap();
        let names: Vec<_> = published.iter().map(|p| p.1.as_str()).collect();
        assert_eq!(names, ["nhóm 1.mp3", "nhóm 2.mp3", "nhóm 3.mp3"]);
        for ((_, _, bytes), end) in published.iter().zip([&b"12"[..], b"3", b"5"]) {
            // One tag at the start, then the sound of the whole group.
            let size = bytes[6..10].iter().fold(0, |n, b| n << 7 | *b as usize);
            assert_eq!(&bytes[size + 10..], end);
        }
        let title: Vec<u8> = "Nhóm 1".encode_utf16().flat_map(u16::to_le_bytes).collect();
        assert!(published[0].2.windows(title.len()).any(|w| w == title));
    }

    #[test]
    fn knows_when_the_app_was_closed_under_it() {
        let queue = queue("cut");
        queue.add(&job("A", &[&["1", "2", "3"]]), None).unwrap();
        assert!(!queue.was_cut_off());
        // Paused by the listener: stays paused after a restart.
        let fake = Fake {
            pauses_after: Some(("1", &queue)),
            ..Fake::default()
        };
        run(&queue, &fake);
        assert!(!Queue::new(queue.dir.clone()).was_cut_off());

        // Started and then the app is closed while it reads.
        assert!(queue.begin());
        assert!(!queue.was_cut_off());
        let queue = Queue::new(queue.dir.clone());
        assert!(queue.was_cut_off());
        let fake = Fake::default();
        run(&queue, &fake);
        assert_eq!(*fake.spoken.lock().unwrap(), ["2", "3"]);
        // Finished: nothing to go on with.
        assert!(!Queue::new(queue.dir.clone()).was_cut_off());
    }

    #[test]
    fn a_removed_job_does_not_run_as_the_next_one() {
        /// Removes the job being read and adds another, as a quick reader does.
        struct Swap<'a>(&'a Queue, Mutex<Vec<String>>);
        impl Studio for Swap<'_> {
            fn speak(
                &self,
                _: Model,
                _: &str,
                text: &str,
                _: f32,
                _: bool,
            ) -> Result<Vec<u8>, String> {
                if text == "old" {
                    self.0.remove(&self.0.list()[0].id).unwrap();
                    self.0.add(&job("New", &[&["n1"], &["n2"]]), None).unwrap();
                }
                Ok(text.into())
            }
            fn publish(&self, file: &Path, _: &str, folder: &str) -> Result<(), String> {
                let text = fs::read_to_string(file).unwrap();
                self.1.lock().unwrap().push(format!("{folder}={text}"));
                Ok(())
            }
            fn changed(&self) {}
        }
        let queue = queue("swap");
        queue
            .add(&job("Old", &[&["old", "old2"], &["old3"]]), None)
            .unwrap();
        let studio = Swap(&queue, Mutex::default());
        assert!(queue.begin());
        queue.run(&studio);
        assert_eq!(
            *studio.1.lock().unwrap(),
            ["readestPM/New=n1", "readestPM/New=n2"]
        );
    }

    #[test]
    fn goes_on_when_a_finished_file_already_left() {
        let queue = queue("left");
        let mut job = job("A", &[&["1"], &["2"], &["3", "4"], &["5"]]);
        for (i, chapter) in job.chapters.iter_mut().enumerate() {
            chapter.file_name = format!("{}.mp3", i / 2);
        }
        queue.add(&job, None).unwrap();
        let progress = queue.dir.join("00000001").join(PROGRESS);
        // Closed after the first file was taken away and before that was noted.
        fs::write(&progress, r#"{"chapter":1,"text":1,"bytes":2}"#).unwrap();
        let fake = Fake::default();
        run(&queue, &fake);
        assert_eq!(*fake.spoken.lock().unwrap(), ["3", "4", "5"]);
        assert_eq!(fake.published.lock().unwrap()[0].2, b"345");
        // Its audio is gone in the middle: the whole file is read again.
        fs::write(&progress, r#"{"chapter":3,"text":0,"bytes":2}"#).unwrap();
        let fake = Fake::default();
        run(&queue, &fake);
        assert_eq!(fake.published.lock().unwrap()[0].2, b"345");
    }

    #[test]
    fn a_failure_is_not_retried_by_itself() {
        let queue = queue("cut-fail");
        queue.add(&job("A", &[&["1", "2"]]), None).unwrap();
        let fake = Fake::default();
        *fake.fails_at.lock().unwrap() = Some("2".into());
        run(&queue, &fake);
        assert!(!Queue::new(queue.dir.clone()).was_cut_off());
    }

    #[test]
    fn counts_words_like_the_app() {
        assert_eq!(count_words("Trời đã sáng, anh ấy… đi!"), 6);
        // Marks written apart from their letter stay in the word.
        assert_eq!(count_words("Vie\u{302}\u{323}t Nam"), 2);
        assert_eq!(count_words(" … "), 0);
    }

    #[test]
    fn a_finished_job_tells_its_time_and_what_was_expected() {
        let queue = queue("spent");
        let mut expected = job("Sách", &[&["một hai", "ba"]]);
        expected.expected_seconds = Some(600.0);
        queue.add(&expected, None).unwrap();
        assert!(queue.begin());
        queue.run(&Fake::default());
        let entry = &queue.list()[0];
        assert!(entry.done);
        assert!(entry.seconds_spent > 0.0);
        assert_eq!(entry.expected_seconds, Some(600.0));
        assert_eq!(entry.progress, 1.0);
    }

    #[test]
    fn progress_counts_words_as_the_time_left_does() {
        let queue = queue("words");
        let fake = Fake {
            pauses_after: Some(("một hai ba", &queue as *const Queue)),
            ..Fake::default()
        };
        queue
            .add(&job("Sách", &[&["một hai ba", "bốn"]]), None)
            .unwrap();
        assert!(queue.begin());
        queue.run(&fake);
        let entry = &queue.list()[0];
        assert!((entry.progress - 0.75).abs() < 1e-9, "{}", entry.progress);
        assert_eq!(entry.words_left, 1);
    }

    #[test]
    fn the_job_being_read_goes_by_its_own_pace() {
        let queue = queue("own-pace");
        queue
            .add(&job("Sách", &[&["một hai ba bốn"]]), None)
            .unwrap();
        queue.note_pace(Model::Nano, 30, 30.0);
        let id = queue.list()[0].id.clone();
        assert!((queue.list()[0].seconds_left.unwrap() - 4.0).abs() < 1e-9);
        let mut pace = Pace::default();
        pace.add(40, 20.0);
        *queue.run_pace_slot() = Some((id, pace));
        assert!((queue.list()[0].seconds_left.unwrap() - 2.0).abs() < 1e-9);
    }

    #[test]
    fn a_fast_export_is_expected_to_take_less_time() {
        let queue = queue("fast");
        let mut fast = job("A", &[&["một hai", "ba"]]);
        fast.model = Model::Nano;
        fast.fast = true;
        queue.add(&fast, None).unwrap();
        queue.note_pace(Model::Nano, 30, 10.0);
        queue.note_pace(Model::Nano, 30, 10.0);
        let left = queue.list()[0].seconds_left.unwrap();
        assert!((left - 1.0 * FAST_SHARE).abs() < 1e-9);
    }

    #[test]
    fn knows_the_words_left_and_learns_the_pace() {
        let queue = queue("pace");
        queue
            .add(&job("A", &[&["một hai", "ba"], &["bốn năm sáu"]]), None)
            .unwrap();
        let entry = &queue.list()[0];
        assert_eq!(entry.words_left, 6);
        // Too little reading to tell yet.
        assert!(entry.seconds_left.is_none());
        queue.note_pace(Model::Nano, 30, 10.0);
        assert!(queue.speeds().is_empty());
        queue.note_pace(Model::Nano, 30, 10.0);
        assert!((queue.speeds()[&Model::Nano] - 3.0).abs() < 1e-9);
        assert!((queue.list()[0].seconds_left.unwrap() - 2.0).abs() < 1e-9);

        // Kept for the next start of the app, and older reading fades.
        let queue = Queue::new(queue.dir.clone());
        assert!((queue.speeds()[&Model::Nano] - 3.0).abs() < 1e-9);
        queue.note_pace(Model::Nano, 3600, 3600.0);
        let speed = queue.speeds()[&Model::Nano];
        assert!(speed > 1.0 && speed < 1.1);
        assert!(!queue.speeds().contains_key(&Model::Zero));

        let fake = Fake {
            pauses_after: Some(("ba", &queue)),
            ..Fake::default()
        };
        run(&queue, &fake);
        assert_eq!(queue.list()[0].words_left, 3);
    }

    #[test]
    fn removed_jobs_are_gone_and_numbers_go_on() {
        let queue = queue("remove");
        queue.add(&job("A", &[&["1"]]), None).unwrap();
        queue.add(&job("B", &[&["2"]]), None).unwrap();
        queue.remove("00000001").unwrap();
        queue.remove("../x").unwrap();
        queue.add(&job("C", &[&["3"]]), None).unwrap();
        let titles: Vec<_> = queue.list().into_iter().map(|e| e.title).collect();
        assert_eq!(titles, ["B", "C"]);
        assert!(queue.add(&job("D", &[&[]]), None).is_err());
    }
}
