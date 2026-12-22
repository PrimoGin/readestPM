//! Fetches the model, the pronunciation dictionary and the voices: from this
//! repository's releases first, else from their authors at pinned revisions.
//! A stopped download goes on where it left off.

use std::fs::File;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use futures_util::StreamExt;
use reqwest::header::RANGE;
use reqwest::{Client, StatusCode};
use sha2::{Digest, Sha256};
use tokio::io::AsyncWriteExt;
use tokio::sync::{Mutex, MutexGuard};

use crate::nano;
use crate::voices;
use crate::zero;

/// Copies of Turbo's and ZeroTTS's files, by the "Voices release" workflow, and
/// of Nano's as `nano-<file>`: 8-bit copies made by this repository, so Nano
/// has no other source.
const MIRROR: &str = "https://github.com/PrimoGin/readestPM/releases/download/voices-v1";
const ZERO: &str = "https://huggingface.co/zeroweight-ai/ZeroTTS/resolve/main";
const ZERO_GGUF: &str = "https://huggingface.co/thuongvv/ZeroTTS-GGUF/resolve/main/gguf";
const TURBO: &str = "https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo/resolve/b5daee790bf7f94da74232259b4d8388dd2b80a7/gguf";
const PHONEMES: &str = "https://raw.githubusercontent.com/pnnbao97/sea-g2p/b98ca19a1365662d70b06bf4e85dd97256629f65/python/sea_g2p/sea_g2p.bin";

pub const CANCELLED: &str = "cancelled";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Model {
    /// The best voices.
    Turbo,
    /// Smaller and quicker.
    Nano,
    /// ZeroTTS, another model.
    Zero,
}

impl Model {
    pub fn voices(self) -> &'static [&'static str] {
        match self {
            Model::Turbo => voices::TURBO,
            Model::Nano => voices::NANO,
            Model::Zero => &zero::VOICES,
        }
    }
}

pub struct Asset {
    /// Tried in turn.
    pub urls: Vec<String>,
    /// Relative to the model's folder.
    pub path: PathBuf,
    /// Relative to the folder above instead, for all models.
    pub shared: bool,
    /// Size and SHA-256 of the large files; the voices are a few KB each.
    pub check: Option<(u64, &'static str)>,
}

impl Asset {
    pub(crate) fn in_dir(&self, dir: &Path) -> PathBuf {
        if self.shared {
            dir.with_file_name(&self.path)
        } else {
            dir.join(&self.path)
        }
    }
}

pub fn model_path(dir: &Path) -> PathBuf {
    dir.join("model.gguf")
}

/// Next to the models' folders: they share it.
pub fn dictionary_path(dir: &Path) -> PathBuf {
    dir.with_file_name("sea_g2p.bin")
}

pub fn voice_dir(dir: &Path, voice: &str) -> Option<PathBuf> {
    voices::TURBO
        .contains(&voice)
        .then(|| dir.join("voices").join(voice))
}

fn dictionary() -> Asset {
    Asset {
        urls: vec![format!("{MIRROR}/sea_g2p.bin"), PHONEMES.into()],
        path: "sea_g2p.bin".into(),
        shared: true,
        check: Some((
            62_829_820,
            "4346e690d0711ebc5231e7a42c5c88aaf6e40377e894b4617c018fd81c6f4096",
        )),
    }
}

pub fn assets(model: Model) -> Vec<Asset> {
    match model {
        Model::Turbo => turbo(),
        Model::Nano => nano(),
        Model::Zero => zero(),
    }
}

/// Size and SHA-256 of `nano::FILES`.
const NANO_CHECKS: [(u64, &str); 6] = [
    (
        2826,
        "220c77a128dc5f8f17a37cd171d78e1c0fd46ee2d552f61d613c2ab36b5c0b57",
    ),
    (
        1559040,
        "eae2729813d01bbf85449bbbe4c46599ed0084bfbf624bdb0ca914cf4c146bfb",
    ),
    (
        365850,
        "f47c773424a662c402d77c9eb1e042bd52f917dc36370ae6e1bfd4c591da86b4",
    ),
    (
        6876984,
        "444e7861e712f6187a888165e54473a20ae2d0ff625a9cd156e8440eac936f78",
    ),
    (
        28856845,
        "417e8299d972e7c17ca2426d6259e3376965a26ca0602db22e9b782e1f9c4c37",
    ),
    (
        39757063,
        "a76a015fa432b3ab7a94ce9127784e424d3301d922c874bb0c892259013bd587",
    ),
];

fn nano() -> Vec<Asset> {
    let files = nano::FILES
        .iter()
        .zip(NANO_CHECKS)
        .map(|(file, check)| Asset {
            urls: vec![format!("{MIRROR}/nano-{file}")],
            path: file.into(),
            shared: false,
            check: Some(check),
        });
    files.chain([dictionary()]).collect()
}

fn turbo() -> Vec<Asset> {
    // The small files first, so a bad connection shows at once.
    let mut assets: Vec<Asset> = voices::TURBO
        .iter()
        .flat_map(|voice| {
            ["ref_codes.txt", "speaker.emb.txt"].map(|file| Asset {
                urls: vec![
                    format!("{MIRROR}/turbo-{voice}-{file}"),
                    format!("{TURBO}/voices/{voice}/{file}"),
                ],
                path: Path::new("voices").join(voice).join(file),
                shared: false,
                check: None,
            })
        })
        .collect();
    assets.push(dictionary());
    assets.push(Asset {
        urls: vec![
            format!("{MIRROR}/vieneu-v3-turbo-q8_0.gguf"),
            format!("{TURBO}/vieneu-v3-turbo-q8_0.gguf"),
        ],
        path: model_path(Path::new("")),
        shared: false,
        check: Some((
            187_917_664,
            "a60569e5d7dd6f24cbb7bb2e7c472bb988ad19563a4e78f0cc67cc53fd189bb4",
        )),
    });
    assets
}

/// Size and SHA-256 of `zero::FILES`, as the "Voices release" workflow found
/// them.
const ZERO_CHECKS: [(u64, &str); 5] = [
    (
        215_556_512,
        "2841287bed42440a0d0b373639acc0206b07e2895be5e48f3eaab46570f1820c",
    ),
    (
        245_760,
        "049b62c0bbc4690e8090b8c93c8fc40d13d2b9cc5eba059d30a1b14bf2247238",
    ),
    (
        191_542,
        "4fd646e8a1fd6694cb9c876c914a516ef8dd84b4f84db2605be1a7388885ae91",
    ),
    (
        681_902,
        "0fbbafe3fd4afa2a019af5c5ced204af6e2d1db044fa40f021525d2aee95b4ac",
    ),
    (
        44_198_912,
        "e69d52e0f4e84ca27850557ee54face46632d3a5a16c89bd246c7c408466dcad",
    ),
];

fn zero() -> Vec<Asset> {
    // Where the authors keep each file; the voices exist only as this
    // repository's copy, in one file.
    let origins = [
        Some(format!("{ZERO_GGUF}/zerotts-q8_0.gguf")),
        None,
        Some(format!("{ZERO}/tokenizer.json")),
        Some(format!("{ZERO}/onnx/codec/{}", zero::FILES[3])),
        Some(format!("{ZERO}/onnx/codec/{}", zero::FILES[4])),
    ];
    let files = zero::FILES
        .iter()
        .zip(ZERO_CHECKS)
        .zip(origins)
        .map(|((file, check), origin)| Asset {
            urls: std::iter::once(format!("{MIRROR}/{file}"))
                .chain(origin)
                .collect(),
            path: file.into(),
            shared: false,
            check: Some(check),
        });
    files.chain([dictionary()]).collect()
}

/// Download size, the few KB of voices aside.
pub fn total_bytes(assets: &[Asset]) -> u64 {
    assets.iter().filter_map(|a| a.check).map(|c| c.0).sum()
}

/// A file only gets its final name once it is complete and checked.
pub fn is_installed(dir: &Path, assets: &[Asset]) -> bool {
    assets.iter().all(|asset| asset.in_dir(dir).is_file())
}

/// Something of this model is on disk, not only what another one left.
pub fn is_started(dir: &Path, assets: &[Asset]) -> bool {
    assets.iter().any(|asset| {
        let path = asset.in_dir(dir);
        !asset.shared && (path.is_file() || part_of(&path).is_file())
    })
}

/// What is on disk of the large files, finished or not.
pub fn bytes_on_disk(dir: &Path, assets: &[Asset]) -> u64 {
    let size = |path: &Path| path.metadata().map(|m| m.len()).unwrap_or(0);
    assets
        .iter()
        .filter(|asset| asset.check.is_some())
        .map(|asset| {
            let path = asset.in_dir(dir);
            size(&path).max(size(&part_of(&path)))
        })
        .sum()
}

pub(crate) fn part_of(path: &Path) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(".part");
    path.with_file_name(name)
}

/// Fetches whatever is missing. `on_bytes` gets the bytes of the large files
/// on disk so far.
pub async fn install(
    client: &Client,
    dir: &Path,
    assets: &[Asset],
    cancelled: &AtomicBool,
    mut on_bytes: impl FnMut(u64),
) -> Result<(), String> {
    let mut finished = 0;
    for asset in assets {
        let path = asset.in_dir(dir);
        // Two models downloading at once must not write the file they share
        // together: the second waits, and finds it there.
        let _turn = match asset.shared {
            true => Some(shared_turn(cancelled).await?),
            false => None,
        };
        if !path.is_file() {
            let counted = asset.check.is_some();
            let mut failed = None;
            for url in &asset.urls {
                let result = fetch(client, url, asset, &path, cancelled, |bytes| {
                    if counted {
                        on_bytes(finished + bytes);
                    }
                })
                .await;
                match result {
                    Ok(()) => {
                        failed = None;
                        break;
                    }
                    Err(e) if e == CANCELLED => return Err(e),
                    // The next place may have it.
                    Err(e) => failed = Some(e),
                }
            }
            if let Some(error) = failed {
                return Err(error);
            }
        }
        finished += asset.check.map_or(0, |(size, _)| size);
        on_bytes(finished);
    }
    Ok(())
}

async fn shared_turn(cancelled: &AtomicBool) -> Result<MutexGuard<'static, ()>, String> {
    static SHARED: Mutex<()> = Mutex::const_new(());
    loop {
        if let Ok(turn) = SHARED.try_lock() {
            return Ok(turn);
        }
        if cancelled.load(Ordering::Relaxed) {
            return Err(CANCELLED.into());
        }
        tokio::time::sleep(Duration::from_millis(200)).await;
    }
}

async fn fetch(
    client: &Client,
    url: &str,
    asset: &Asset,
    path: &Path,
    cancelled: &AtomicBool,
    mut on_bytes: impl FnMut(u64),
) -> Result<(), String> {
    let text = |e: io::Error| e.to_string();
    if let Some(parent) = path.parent() {
        tokio::fs::create_dir_all(parent).await.map_err(text)?;
    }
    let part = part_of(path);
    let mut have = match asset.check {
        Some((size, _)) => tokio::fs::metadata(&part)
            .await
            .map(|m| m.len())
            .ok()
            .filter(|have| *have <= size)
            .unwrap_or(0),
        None => 0,
    };
    if asset.check.is_none_or(|(size, _)| have < size) {
        let mut request = client.get(url);
        if have > 0 {
            request = request.header(RANGE, format!("bytes={have}-"));
        }
        let response = request
            .send()
            .await
            .and_then(|r| r.error_for_status())
            .map_err(|e| e.to_string())?;
        if response.status() != StatusCode::PARTIAL_CONTENT {
            have = 0;
        }
        let mut file = tokio::fs::OpenOptions::new()
            .create(true)
            .write(true)
            .append(have > 0)
            .truncate(have == 0)
            .open(&part)
            .await
            .map_err(text)?;
        let mut body = response.bytes_stream();
        while let Some(chunk) = body.next().await {
            let chunk = match chunk {
                Ok(_) if cancelled.load(Ordering::Relaxed) => {
                    file.flush().await.map_err(text)?;
                    return Err(CANCELLED.into());
                }
                Ok(chunk) => chunk,
                Err(e) => {
                    // Keep what arrived for the next try.
                    file.flush().await.map_err(text)?;
                    return Err(e.to_string());
                }
            };
            file.write_all(&chunk).await.map_err(text)?;
            have += chunk.len() as u64;
            on_bytes(have);
        }
        file.flush().await.map_err(text)?;
        file.sync_all().await.map_err(text)?;
    }
    if let Some((size, sha256)) = asset.check {
        if have < size {
            return Err(format!("the download stopped at {have} of {size} bytes"));
        }
        let checked = part.clone();
        let actual = tokio::task::spawn_blocking(move || hash(&checked))
            .await
            .map_err(|e| e.to_string())?
            .map_err(text)?;
        if actual != sha256 {
            tokio::fs::remove_file(&part).await.map_err(text)?;
            return Err(format!("{} arrived damaged", asset.path.display()));
        }
    }
    tokio::fs::rename(&part, path).await.map_err(text)
}

pub(crate) fn hash(path: &Path) -> io::Result<String> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0; 1 << 20];
    loop {
        match file.read(&mut buffer)? {
            0 => return Ok(format!("{:x}", hasher.finalize())),
            n => hasher.update(&buffer[..n]),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};
    use tokio::io::AsyncReadExt;
    use tokio::net::TcpListener;

    const BODY: &[u8] = b"0123456789";
    const BODY_SHA256: &str = "84d89877f0d4041efb6bf91a16f0248f2fd573e6af05c19f96bedb9f882f7882";

    /// Serves BODY and honours Range; returns its address and the ranges seen.
    async fn server() -> (String, Arc<Mutex<Vec<String>>>) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = format!("http://{}", listener.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let ranges = seen.clone();
        tokio::spawn(async move {
            loop {
                let (mut socket, _) = listener.accept().await.unwrap();
                let mut buffer = [0; 2048];
                let n = socket.read(&mut buffer).await.unwrap();
                let request = String::from_utf8_lossy(&buffer[..n]).to_lowercase();
                let range = request
                    .lines()
                    .find_map(|l| l.strip_prefix("range: bytes="))
                    .unwrap_or("")
                    .to_string();
                let from: usize = range.trim_end_matches('-').parse().unwrap_or(0);
                let status = if range.is_empty() {
                    "200 OK"
                } else {
                    "206 Partial Content"
                };
                ranges.lock().unwrap().push(range);
                let body = &BODY[from..];
                let head = format!(
                    "HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
                    body.len()
                );
                socket.write_all(head.as_bytes()).await.unwrap();
                socket.write_all(body).await.unwrap();
            }
        });
        (address, seen)
    }

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("vieneu-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn asset(url: &str, sha256: &'static str) -> Vec<Asset> {
        vec![Asset {
            urls: vec![url.into()],
            path: "sub/file.bin".into(),
            shared: false,
            check: Some((BODY.len() as u64, sha256)),
        }]
    }

    #[tokio::test]
    async fn resumes_a_partial_file() {
        let (url, seen) = server().await;
        let dir = folder("resume");
        let assets = asset(&url, BODY_SHA256);
        std::fs::create_dir_all(dir.join("sub")).unwrap();
        std::fs::write(dir.join("sub/file.bin.part"), &BODY[..4]).unwrap();
        assert!(!is_installed(&dir, &assets));
        assert_eq!(bytes_on_disk(&dir, &assets), 4);

        let mut last = 0;
        let go = AtomicBool::new(false);
        install(&Client::new(), &dir, &assets, &go, |n| last = n)
            .await
            .unwrap();
        assert_eq!(std::fs::read(dir.join("sub/file.bin")).unwrap(), BODY);
        assert_eq!(*seen.lock().unwrap(), ["4-"]);
        assert_eq!(last, 10);
        assert!(is_installed(&dir, &assets));
        // Nothing left to fetch.
        install(&Client::new(), &dir, &assets, &go, |_| {})
            .await
            .unwrap();
        assert_eq!(seen.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn models_at_once_fetch_the_shared_file_once() {
        let (url, seen) = server().await;
        let root = folder("together");
        let mut assets = asset(&url, BODY_SHA256);
        assets[0].path = "shared.bin".into();
        assets[0].shared = true;
        let go = AtomicBool::new(false);
        let client = Client::new();
        let (a, b) = (root.join("a"), root.join("b"));
        let both = tokio::join!(
            install(&client, &a, &assets, &go, |_| {}),
            install(&client, &b, &assets, &go, |_| {}),
        );
        assert_eq!(both, (Ok(()), Ok(())));
        assert_eq!(std::fs::read(root.join("shared.bin")).unwrap(), BODY);
        assert_eq!(seen.lock().unwrap().len(), 1);
    }

    #[tokio::test]
    async fn rejects_a_damaged_file_and_starts_over() {
        let (url, _) = server().await;
        let dir = folder("damaged");
        let error = install(
            &Client::new(),
            &dir,
            &asset(&url, "00"),
            &AtomicBool::new(false),
            |_| {},
        )
        .await
        .unwrap_err();
        assert!(error.contains("damaged"), "{error}");
        assert_eq!(bytes_on_disk(&dir, &asset(&url, "00")), 0);
    }

    #[tokio::test]
    async fn cancelling_leaves_no_finished_file() {
        let (url, _) = server().await;
        let dir = folder("cancel");
        let assets = asset(&url, BODY_SHA256);
        let error = install(
            &Client::new(),
            &dir,
            &assets,
            &AtomicBool::new(true),
            |_| {},
        )
        .await
        .unwrap_err();
        assert_eq!(error, CANCELLED);
        assert!(!is_installed(&dir, &assets));
    }

    #[test]
    fn zero_comes_from_this_repository_first() {
        let assets = assets(Model::Zero);
        assert_eq!(assets.len(), zero::FILES.len() + 1);
        assert!(assets
            .iter()
            .all(|a| a.urls[0].contains("PrimoGin/readestPM")));
        // The voices are only this repository's copy.
        assert_eq!(assets[1].urls.len(), 1);
        assert_eq!(total_bytes(&assets), 260_874_628 + 62_829_820);
    }

    #[tokio::test]
    async fn tries_the_next_place_when_one_fails() {
        let (url, _) = server().await;
        let dir = folder("fallback");
        let mut assets = asset(&url, BODY_SHA256);
        assets[0]
            .urls
            .insert(0, "http://127.0.0.1:9/nothing".into());
        install(
            &Client::new(),
            &dir,
            &assets,
            &AtomicBool::new(false),
            |_| {},
        )
        .await
        .unwrap();
        assert_eq!(std::fs::read(dir.join("sub/file.bin")).unwrap(), BODY);
    }

    #[test]
    fn every_voice_has_its_two_files() {
        let assets = assets(Model::Turbo);
        assert_eq!(assets.len(), voices::TURBO.len() * 2 + 2);
        assert_eq!(total_bytes(&assets), 250_747_484);
        assert!(voice_dir(Path::new("/x"), "../adam").is_none());
    }
}
