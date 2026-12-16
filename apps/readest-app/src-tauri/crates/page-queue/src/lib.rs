//! Fetches a list of pages and puts them on disk until someone takes them. It
//! needs no screen: the app may sleep while the pages come in.
//!
//! Each request waits its turn. A site that turns requests down is asked less
//! often; pages it would not give are tried again at the end, slower. Without
//! a network everything waits.

use std::collections::hash_map::DefaultHasher;
use std::collections::{HashMap, VecDeque};
use std::fs;
use std::future::Future;
use std::hash::{Hash, Hasher};
use std::path::{Path, PathBuf};
use std::pin::Pin;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio::sync::Notify;
use tokio::time::{timeout, Instant};

const WORKERS: usize = 4;
/// Tries for a page, the first one included.
const TRIES: u32 = 3;
const MAX_EXTRA: Duration = Duration::from_secs(8);
const SLOW_ANSWER: Duration = Duration::from_secs(5);
/// Between two requests when pages are tried again.
const LATER_GAP: Duration = Duration::from_millis(1000);
/// So many pages refused at full speed, and the speed goes down for good.
const REFUSALS_AT_FULL_SPEED: u32 = 5;
const STEADY_GAP: Duration = Duration::from_millis(250);
/// So many pages refused in a row, and the site is left alone for a while.
const REFUSED_IN_A_ROW: u32 = 8;
const RESTS: [Duration; 2] = [Duration::from_secs(60), Duration::from_secs(180)];
const FIRST_WAIT: Duration = Duration::from_secs(3);
const LONGEST_WAIT: Duration = Duration::from_secs(30);
/// The last page is not worth a longer wait.
const LAST_PAGE_TRIES: u32 = 6;
/// Without a network for so long, the download ends.
const PATIENCE: Duration = Duration::from_secs(30 * 60);

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    /// Where redirects led.
    pub url: String,
    pub status: u16,
    pub content_type: String,
    /// Base64.
    pub body: String,
}

/// Why there is no answer at all.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Trouble {
    /// No connection: the phone is offline, or the site is down.
    Offline,
    /// Asked, but nothing came back in time.
    NoAnswer,
    /// Asking again is no use.
    Hopeless,
}

pub type Answer = Pin<Box<dyn Future<Output = Result<Page, Trouble>> + Send>>;

/// A page as it was asked for; without `page` the site never gave it.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Delivery {
    pub url: String,
    pub page: Option<Page>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum State {
    #[default]
    Running,
    /// Every page was asked for.
    Finished,
    /// By the reader.
    Paused,
    /// The site turns everything down.
    Refused,
    /// No network for too long.
    Offline,
}

#[derive(Clone, Copy, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub state: State,
    /// Pages dealt with, given or not.
    pub done: usize,
    pub failed: usize,
    /// For the network.
    pub waiting: bool,
    /// The site did not bear full speed.
    pub slowed: bool,
}

struct Item {
    url: String,
    tries: u32,
    /// Times there was no connection, and those after which others came through.
    unreached: u32,
    lost: u32,
    given_before: usize,
}

struct Inner {
    queue: VecDeque<Item>,
    later: Vec<Item>,
    asking: usize,
    /// Trying again what went wrong.
    again: bool,
    gap: Duration,
    extra: Duration,
    next_turn: Instant,
    refused_at_full_speed: u32,
    refused_in_a_row: u32,
    rests: usize,
    given: usize,
    offline_since: Option<Instant>,
    offline_wait: Duration,
    status: Status,
    ready: VecDeque<String>,
}

pub struct Run {
    dir: PathBuf,
    inner: Mutex<Inner>,
    /// Something new to take, or the end.
    news: Notify,
    stop: Notify,
}

fn file_of(dir: &Path, url: &str) -> PathBuf {
    let mut hasher = DefaultHasher::new();
    url.hash(&mut hasher);
    dir.join(format!("{:016x}.json", hasher.finish()))
}

fn read(dir: &Path, url: &str) -> Option<Delivery> {
    let delivery: Delivery = serde_json::from_slice(&fs::read(file_of(dir, url)).ok()?).ok()?;
    (delivery.url == url).then_some(delivery)
}

/// The site says "not now", or "not like this".
fn is_refusal(status: u16) -> bool {
    matches!(
        status,
        401 | 403 | 408 | 425 | 429 | 500 | 502 | 503 | 504 | 520..=527
    )
}

impl Run {
    /// Pages that an earlier run left in `dir` are ready at once.
    pub fn start<F>(dir: PathBuf, urls: Vec<String>, gap: Duration, fetch: F) -> Arc<Self>
    where
        F: Fn(String) -> Answer + Send + Sync + 'static,
    {
        let _ = fs::create_dir_all(&dir);
        let mut ready = VecDeque::new();
        let mut queue = VecDeque::new();
        for url in urls {
            if file_of(&dir, &url).exists() && read(&dir, &url).is_some_and(|d| d.page.is_some()) {
                ready.push_back(url);
            } else {
                queue.push_back(Item {
                    url,
                    tries: 0,
                    unreached: 0,
                    lost: 0,
                    given_before: 0,
                });
            }
        }
        let run = Arc::new(Self {
            dir,
            inner: Mutex::new(Inner {
                status: Status {
                    done: ready.len(),
                    ..Status::default()
                },
                queue,
                ready,
                later: Vec::new(),
                asking: 0,
                again: false,
                gap,
                extra: Duration::ZERO,
                next_turn: Instant::now(),
                refused_at_full_speed: 0,
                refused_in_a_row: 0,
                rests: 0,
                given: 0,
                offline_since: None,
                offline_wait: FIRST_WAIT,
            }),
            news: Notify::new(),
            stop: Notify::new(),
        });
        let fetch = Arc::new(fetch);
        let workers: Vec<_> = (0..WORKERS)
            .map(|_| tokio::spawn(run.clone().work(fetch.clone())))
            .collect();
        let end = run.clone();
        tokio::spawn(async move {
            for worker in workers {
                let _ = worker.await;
            }
            let mut inner = end.lock();
            if inner.status.state == State::Running {
                inner.status.state = State::Finished;
            }
            inner.status.waiting = false;
            drop(inner);
            end.news.notify_waiters();
        });
        run
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn status(&self) -> Status {
        self.lock().status
    }

    pub fn pause(&self) {
        self.finish(State::Paused);
    }

    pub fn set_gap(&self, gap: Duration) {
        let mut inner = self.lock();
        inner.gap = gap;
        inner.next_turn = inner.next_turn.min(Instant::now() + gap);
    }

    fn finish(&self, state: State) {
        let mut inner = self.lock();
        if inner.status.state == State::Running {
            inner.status.state = state;
        }
        drop(inner);
        self.stop.notify_waiters();
        self.news.notify_waiters();
    }

    /// The next page; waits for it. None when it takes too long or the run has
    /// ended, see `status`.
    pub async fn take(&self, patience: Duration) -> Option<Delivery> {
        let wait = async {
            loop {
                let news = self.news.notified();
                tokio::pin!(news);
                // Before looking, so nothing that comes meanwhile is missed.
                news.as_mut().enable();
                {
                    let mut inner = self.lock();
                    if let Some(url) = inner.ready.pop_front() {
                        let delivery = read(&self.dir, &url);
                        let _ = fs::remove_file(file_of(&self.dir, &url));
                        return Some(delivery.unwrap_or(Delivery { url, page: None }));
                    }
                    if inner.status.state != State::Running && inner.asking == 0 {
                        return None;
                    }
                }
                news.await;
            }
        };
        timeout(patience, wait).await.ok().flatten()
    }

    async fn work<F>(self: Arc<Self>, fetch: Arc<F>)
    where
        F: Fn(String) -> Answer + Send + Sync + 'static,
    {
        loop {
            let (item, at) = {
                let mut inner = self.lock();
                if inner.status.state != State::Running {
                    return;
                }
                if inner.queue.is_empty() && inner.asking == 0 {
                    if inner.later.is_empty() {
                        return;
                    }
                    inner.queue = std::mem::take(&mut inner.later).into();
                    inner.again = true;
                }
                match inner.queue.pop_front() {
                    Some(item) => {
                        inner.asking += 1;
                        let gap = match inner.again {
                            true => inner.gap.max(LATER_GAP),
                            false => inner.gap,
                        };
                        let at = inner.next_turn.max(Instant::now());
                        inner.next_turn = at + gap + inner.extra;
                        (Some(item), at)
                    }
                    // What the others are asking for may have to be asked again.
                    None => (None, Instant::now() + Duration::from_millis(100)),
                }
            };
            let stopped = self.sleep_until(at).await;
            let Some(item) = item else { continue };
            if stopped {
                let mut inner = self.lock();
                inner.asking -= 1;
                inner.queue.push_front(item);
                return;
            }
            let asked = Instant::now();
            let answer = fetch(item.url.clone()).await;
            self.settle(item, answer, asked.elapsed());
            self.news.notify_waiters();
        }
    }

    /// Returns whether the run was stopped meanwhile.
    async fn sleep_until(&self, at: Instant) -> bool {
        loop {
            let stop = self.stop.notified();
            tokio::pin!(stop);
            stop.as_mut().enable();
            let until = {
                let inner = self.lock();
                if inner.status.state != State::Running {
                    return true;
                }
                // A wait that began after this request got its turn.
                match inner.offline_since {
                    Some(_) => at.max(inner.next_turn),
                    None => at,
                }
            };
            if until <= Instant::now() {
                return false;
            }
            tokio::select! {
                () = tokio::time::sleep_until(until) => {}
                () = stop => {}
            }
            if Instant::now() >= at && self.lock().offline_since.is_some() {
                // One request finds out whether the network is back.
                return self.lock().status.state != State::Running;
            }
        }
    }

    fn settle(&self, mut item: Item, answer: Result<Page, Trouble>, took: Duration) {
        let refused = match &answer {
            Ok(page) => is_refusal(page.status),
            Err(trouble) => *trouble == Trouble::NoAnswer,
        };
        // Written before the lock is taken: others go on meanwhile.
        let given = !refused && answer.is_ok();
        let last = item.tries + 1 >= TRIES;
        if given || (refused && last) || answer == Err(Trouble::Hopeless) {
            self.keep(&item.url, answer.as_ref().ok());
        }

        let mut inner = self.lock();
        inner.asking -= 1;
        let now = Instant::now();
        if answer == Err(Trouble::Offline) {
            if item.given_before != inner.given {
                item.given_before = inner.given;
                item.lost += 1;
            }
            item.unreached += 1;
            let alone = inner.queue.is_empty() && inner.later.is_empty() && inner.asking == 0;
            let since = *inner.offline_since.get_or_insert(now);
            inner.status.waiting = true;
            if item.lost >= TRIES || (alone && inner.given > 0 && item.unreached >= LAST_PAGE_TRIES)
            {
                drop(inner);
                self.keep(&item.url, None);
                let mut inner = self.lock();
                inner.status.done += 1;
                inner.status.failed += 1;
                inner.ready.push_back(item.url);
                return;
            }
            inner.queue.push_front(item);
            inner.next_turn = now + inner.offline_wait;
            inner.offline_wait = (inner.offline_wait * 2).min(LONGEST_WAIT);
            let over = now - since >= PATIENCE;
            drop(inner);
            if over {
                self.finish(State::Offline);
            }
            return;
        }
        // Someone answered.
        if inner.offline_since.take().is_some() {
            inner.status.waiting = false;
            inner.offline_wait = FIRST_WAIT;
            inner.next_turn = now;
        }
        if !refused {
            inner.refused_in_a_row = 0;
            inner.rests = 0;
            inner.given += 1;
            if took > SLOW_ANSWER {
                inner.extra = (inner.extra + Duration::from_millis(300)).min(MAX_EXTRA);
            } else if inner.extra < Duration::from_millis(50) {
                inner.extra = Duration::ZERO;
            } else {
                inner.extra = inner.extra.mul_f32(0.9);
            }
            inner.status.done += 1;
            if answer.is_err() {
                inner.status.failed += 1;
            }
            inner.ready.push_back(item.url);
            return;
        }

        inner.extra = (inner.extra * 2).clamp(Duration::from_millis(500), MAX_EXTRA);
        if inner.gap.is_zero() {
            inner.refused_at_full_speed += 1;
            if inner.refused_at_full_speed >= REFUSALS_AT_FULL_SPEED {
                inner.gap = STEADY_GAP;
                inner.status.slowed = true;
            }
        }
        item.tries += 1;
        if last {
            inner.status.done += 1;
            inner.status.failed += 1;
            inner.ready.push_back(item.url);
        } else {
            inner.later.push(item);
        }
        // Pages that failed before may simply not exist any more.
        if inner.again {
            return;
        }
        inner.refused_in_a_row += 1;
        if inner.refused_in_a_row >= REFUSED_IN_A_ROW {
            inner.refused_in_a_row = 0;
            match RESTS.get(inner.rests) {
                Some(rest) => {
                    inner.rests += 1;
                    inner.next_turn = now + *rest;
                }
                None => {
                    drop(inner);
                    self.finish(State::Refused);
                }
            }
        }
    }

    fn keep(&self, url: &str, page: Option<&Page>) {
        let delivery = Delivery {
            url: url.into(),
            page: page.cloned(),
        };
        let file = file_of(&self.dir, url);
        let draft = file.with_extension("new");
        let written = serde_json::to_vec(&delivery)
            .map_err(|e| e.to_string())
            .and_then(|bytes| fs::write(&draft, bytes).map_err(|e| e.to_string()))
            .and_then(|()| fs::rename(&draft, &file).map_err(|e| e.to_string()));
        // Comes out as a page that is missing, and can be asked for again.
        if written.is_err() {
            let _ = fs::remove_file(&draft);
        }
    }
}

/// Folders with a run's pages, one for each novel.
pub struct Runs {
    dir: PathBuf,
    current: Mutex<HashMap<String, Arc<Run>>>,
}

impl Runs {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            current: Mutex::default(),
        }
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<String, Arc<Run>>> {
        self.current.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn folder(&self, id: &str) -> PathBuf {
        let name = file_of(Path::new(""), id);
        self.dir.join(name.with_extension(""))
    }

    /// Takes the place of every run there is.
    pub fn start<F>(&self, id: &str, urls: Vec<String>, gap: Duration, fetch: F) -> Arc<Run>
    where
        F: Fn(String) -> Answer + Send + Sync + 'static,
    {
        let mut current = self.lock();
        for (_, old) in current.drain() {
            old.pause();
        }
        let run = Run::start(self.folder(id), urls, gap, fetch);
        current.insert(id.into(), run.clone());
        run
    }

    pub fn get(&self, id: &str) -> Option<Arc<Run>> {
        self.lock().get(id).cloned()
    }

    pub fn is_busy(&self) -> bool {
        let busy = |run: &Arc<Run>| run.status().state == State::Running;
        self.lock().values().any(busy)
    }

    pub fn each(&self, act: impl Fn(&Run)) {
        self.lock().values().for_each(|run| act(run));
    }

    /// Forgets the pages that nobody took.
    pub fn clear(&self, id: &str) {
        if let Some(run) = self.lock().remove(id) {
            run.pause();
        }
        let _ = fs::remove_dir_all(self.folder(id));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    const LONG: Duration = Duration::from_secs(100_000);

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("page-queue-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    fn urls(count: usize) -> Vec<String> {
        (0..count).map(|i| format!("https://a.vn/{i}")).collect()
    }

    fn page(url: &str, status: u16) -> Page {
        Page {
            url: url.into(),
            status,
            content_type: "text/html".into(),
            body: "PA==".into(),
        }
    }

    /// `answer(url, how many requests before it)`.
    fn site(
        answer: impl Fn(&str, usize) -> Result<u16, Trouble> + Send + Sync + 'static,
    ) -> impl Fn(String) -> Answer + Send + Sync + 'static {
        let asked = AtomicUsize::new(0);
        move |url| {
            let answer = answer(&url, asked.fetch_add(1, Ordering::SeqCst));
            Box::pin(async move {
                tokio::time::sleep(Duration::from_millis(20)).await;
                answer.map(|status| page(&url, status))
            })
        }
    }

    async fn all(run: &Run) -> HashMap<String, Option<u16>> {
        let mut found = HashMap::new();
        while let Some(delivery) = run.take(LONG).await {
            found.insert(delivery.url, delivery.page.map(|p| p.status));
        }
        found
    }

    #[tokio::test(start_paused = true)]
    async fn gives_every_page_once() {
        let dir = folder("every");
        let run = Run::start(
            dir.clone(),
            urls(50),
            Duration::from_millis(250),
            site(|_, _| Ok(200)),
        );
        let began = Instant::now();
        let found = all(&run).await;
        assert_eq!(found.len(), 50);
        assert!(found.values().all(|s| *s == Some(200)));
        assert_eq!(run.status().state, State::Finished);
        assert_eq!((run.status().done, run.status().failed), (50, 0));
        let took = began.elapsed().as_millis();
        assert!((12_000..14_000).contains(&took), "{took}");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 0);
    }

    #[tokio::test(start_paused = true)]
    async fn tries_refused_pages_again_at_the_end() {
        let run = Run::start(
            folder("again"),
            urls(30),
            Duration::ZERO,
            // Page 3 comes later, page 7 never, page 9 does not exist.
            site(|url, before| match url.rsplit('/').next().unwrap() {
                "3" if before < 25 => Ok(503),
                "7" => Err(Trouble::NoAnswer),
                "9" => Ok(404),
                _ => Ok(200),
            }),
        );
        let found = all(&run).await;
        assert_eq!(found.len(), 30);
        assert_eq!(found["https://a.vn/3"], Some(200));
        assert_eq!(found["https://a.vn/7"], None);
        assert_eq!(found["https://a.vn/9"], Some(404));
        assert_eq!(run.status().state, State::Finished);
        assert_eq!(run.status().failed, 1);
    }

    #[tokio::test(start_paused = true)]
    async fn slows_down_then_gives_up_on_a_closed_site() {
        let run = Run::start(
            folder("closed"),
            urls(100),
            Duration::ZERO,
            site(|_, before| if before < 10 { Ok(200) } else { Ok(429) }),
        );
        let began = Instant::now();
        let found = all(&run).await;
        assert_eq!(found.len(), 10);
        let status = run.status();
        assert_eq!(status.state, State::Refused);
        assert!(status.slowed);
        assert!(began.elapsed() > RESTS[0] + RESTS[1]);
    }

    #[tokio::test(start_paused = true)]
    async fn waits_for_the_network() {
        let back = Instant::now() + Duration::from_secs(600);
        let run = Run::start(
            folder("offline"),
            urls(40),
            Duration::ZERO,
            site(
                move |_, before| match before >= 20 && Instant::now() < back {
                    true => Err(Trouble::Offline),
                    false => Ok(200),
                },
            ),
        );
        tokio::time::sleep(Duration::from_secs(300)).await;
        assert!(run.status().waiting);
        let found = all(&run).await;
        assert_eq!(found.len(), 40);
        assert!(found.values().all(|s| *s == Some(200)));
        assert!(!run.status().waiting);

        let run = Run::start(
            folder("gone"),
            urls(4),
            Duration::ZERO,
            site(|_, _| Err(Trouble::Offline)),
        );
        assert!(all(&run).await.is_empty());
        assert_eq!(run.status().state, State::Offline);
    }

    #[tokio::test(start_paused = true)]
    async fn one_page_without_a_connection_holds_nobody_up() {
        let run = Run::start(
            folder("one"),
            urls(30),
            Duration::ZERO,
            site(|url, _| match url.ends_with("/5") {
                true => Err(Trouble::Offline),
                false => Ok(200),
            }),
        );
        let found = all(&run).await;
        assert_eq!(found.len(), 30);
        assert_eq!(found["https://a.vn/5"], None);
    }

    #[tokio::test(start_paused = true)]
    async fn goes_on_after_a_pause_with_what_is_on_disk() {
        let runs = Runs::new(folder("pause"));
        let gap = Duration::from_millis(250);
        let run = runs.start("truyện", urls(40), gap, site(|_, _| Ok(200)));
        tokio::time::sleep(Duration::from_secs(5)).await;
        runs.get("truyện").unwrap().pause();
        tokio::time::sleep(Duration::from_secs(1)).await;
        assert_eq!(run.status().state, State::Paused);
        let had = run.status().done;
        assert!((10..30).contains(&had), "{had}");

        // As after the app was closed: a new run over the same folder.
        let asked = Arc::new(AtomicUsize::new(0));
        let count = asked.clone();
        let run = runs.start(
            "truyện",
            urls(40),
            gap,
            site(move |_, _| {
                count.fetch_add(1, Ordering::SeqCst);
                Ok(200)
            }),
        );
        assert_eq!(all(&run).await.len(), 40);
        assert_eq!(asked.load(Ordering::SeqCst), 40 - had);
        runs.clear("truyện");
        assert!(!runs.folder("truyện").exists());
    }

    #[tokio::test(start_paused = true)]
    async fn stays_patient_only_so_long() {
        let run = Run::start(
            folder("take"),
            urls(1),
            Duration::ZERO,
            |_: String| -> Answer { Box::pin(std::future::pending()) },
        );
        assert_eq!(run.take(Duration::from_secs(20)).await, None);
        assert_eq!(run.status().state, State::Running);
    }
}
