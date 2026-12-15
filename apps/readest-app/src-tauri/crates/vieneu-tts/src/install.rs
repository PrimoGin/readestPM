//! Fetches the model, the pronunciation dictionary and the voices from their
//! authors, at pinned revisions. A stopped download goes on where it left off.

use std::fs::File;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use futures_util::StreamExt;
use reqwest::header::RANGE;
use reqwest::{Client, StatusCode};
use sha2::{Digest, Sha256};
use tokio::io::AsyncWriteExt;

use crate::voices::VOICES;

const MODEL: &str = "https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo/resolve/b5daee790bf7f94da74232259b4d8388dd2b80a7/gguf";
const PHONEMES: &str = "https://raw.githubusercontent.com/pnnbao97/sea-g2p/b98ca19a1365662d70b06bf4e85dd97256629f65/python/sea_g2p/sea_g2p.bin";

pub const CANCELLED: &str = "cancelled";

pub struct Asset {
    pub url: String,
    /// Relative to the install folder.
    pub path: PathBuf,
    /// Size and SHA-256 of the large files; the voices are a few KB each.
    pub check: Option<(u64, &'static str)>,
}

pub fn model_path(dir: &Path) -> PathBuf {
    dir.join("model.gguf")
}

pub fn dictionary_path(dir: &Path) -> PathBuf {
    dir.join("sea_g2p.bin")
}

pub fn voice_dir(dir: &Path, voice: &str) -> Option<PathBuf> {
    VOICES
        .contains(&voice)
        .then(|| dir.join("voices").join(voice))
}

pub fn assets() -> Vec<Asset> {
    // The small files first, so a bad connection shows at once.
    let mut assets: Vec<Asset> = VOICES
        .iter()
        .flat_map(|voice| {
            ["ref_codes.txt", "speaker.emb.txt"].map(|file| Asset {
                url: format!("{MODEL}/voices/{voice}/{file}"),
                path: Path::new("voices").join(voice).join(file),
                check: None,
            })
        })
        .collect();
    assets.push(Asset {
        url: PHONEMES.into(),
        path: dictionary_path(Path::new("")),
        check: Some((
            62_829_820,
            "4346e690d0711ebc5231e7a42c5c88aaf6e40377e894b4617c018fd81c6f4096",
        )),
    });
    assets.push(Asset {
        url: format!("{MODEL}/vieneu-v3-turbo-q8_0.gguf"),
        path: model_path(Path::new("")),
        check: Some((
            187_917_664,
            "a60569e5d7dd6f24cbb7bb2e7c472bb988ad19563a4e78f0cc67cc53fd189bb4",
        )),
    });
    assets
}

/// Download size, the few KB of voices aside.
pub fn total_bytes(assets: &[Asset]) -> u64 {
    assets.iter().filter_map(|a| a.check).map(|c| c.0).sum()
}

/// A file only gets its final name once it is complete and checked.
pub fn is_installed(dir: &Path, assets: &[Asset]) -> bool {
    assets.iter().all(|asset| dir.join(&asset.path).is_file())
}

/// What is on disk of the large files, finished or not.
pub fn bytes_on_disk(dir: &Path, assets: &[Asset]) -> u64 {
    let size = |path: &Path| path.metadata().map(|m| m.len()).unwrap_or(0);
    assets
        .iter()
        .filter(|asset| asset.check.is_some())
        .map(|asset| {
            let path = dir.join(&asset.path);
            size(&path).max(size(&part_of(&path)))
        })
        .sum()
}

fn part_of(path: &Path) -> PathBuf {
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
        let path = dir.join(&asset.path);
        if !path.is_file() {
            let counted = asset.check.is_some();
            fetch(client, asset, &path, cancelled, |bytes| {
                if counted {
                    on_bytes(finished + bytes);
                }
            })
            .await?;
        }
        finished += asset.check.map_or(0, |(size, _)| size);
        on_bytes(finished);
    }
    Ok(())
}

async fn fetch(
    client: &Client,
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
        let mut request = client.get(&asset.url);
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

fn hash(path: &Path) -> io::Result<String> {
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
            url: url.into(),
            path: "sub/file.bin".into(),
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
    fn every_voice_has_its_two_files() {
        let assets = assets();
        assert_eq!(assets.len(), VOICES.len() * 2 + 2);
        assert_eq!(total_bytes(&assets), 250_747_484);
        assert!(voice_dir(Path::new("/x"), "../adam").is_none());
    }
}
