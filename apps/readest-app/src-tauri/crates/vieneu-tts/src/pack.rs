//! A model's files as one zip, to keep them off the phone or move them to
//! another one; and back. A file only takes its place once it is checked, so a
//! damaged or foreign zip never replaces voices that work.

use std::fs::{self, File};
use std::io::{self, Read, Seek, Write};
use std::path::Path;

use serde::{Deserialize, Serialize};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::install::{self, assets, Asset, Model};

/// What the zip holds, first in it.
const MANIFEST: &str = "readestpm-voices.json";
/// Where the file the models share goes in the zip.
const SHARED: &str = "shared";
/// The voices are a few KB; anything larger is not one of them.
const MAX_UNCHECKED: u64 = 4 << 20;

#[derive(Serialize, Deserialize)]
struct Manifest {
    version: u32,
    model: Model,
}

fn entry_name(asset: &Asset) -> String {
    let path = asset.path.to_string_lossy().replace('\\', "/");
    if asset.shared {
        format!("{SHARED}/{path}")
    } else {
        path
    }
}

/// `on_file` gets each file's number and how many there are.
pub fn export<W: Write + Seek>(
    model: Model,
    dir: &Path,
    out: W,
    mut on_file: impl FnMut(usize, usize),
) -> Result<(), String> {
    let assets = assets(model);
    if !install::is_installed(dir, &assets) {
        return Err("these voices are not all on the phone".into());
    }
    let text = |e: zip::result::ZipError| e.to_string();
    let mut zip = ZipWriter::new(out);
    zip.start_file(
        MANIFEST,
        SimpleFileOptions::default().compression_method(CompressionMethod::Deflated),
    )
    .map_err(text)?;
    let manifest =
        serde_json::to_vec(&Manifest { version: 1, model }).map_err(|e| e.to_string())?;
    zip.write_all(&manifest).map_err(|e| e.to_string())?;
    for (i, asset) in assets.iter().enumerate() {
        on_file(i + 1, assets.len());
        let mut file = File::open(asset.in_dir(dir)).map_err(|e| e.to_string())?;
        let len = file.metadata().map(|m| m.len()).unwrap_or(0);
        // The weights hardly shrink; storing them keeps it quick.
        let options = SimpleFileOptions::default()
            .compression_method(CompressionMethod::Stored)
            .large_file(len >= u64::from(u32::MAX));
        zip.start_file(entry_name(asset), options).map_err(text)?;
        io::copy(&mut file, &mut zip).map_err(|e| e.to_string())?;
    }
    zip.finish()
        .map_err(text)?
        .flush()
        .map_err(|e| e.to_string())
}

/// The model the zip is for, without unpacking it.
pub fn model_of<R: Read + Seek>(input: R) -> Result<Model, String> {
    manifest(&mut ZipArchive::new(input).map_err(|_| NOT_VOICES.to_string())?).map(|m| m.model)
}

const NOT_VOICES: &str = "this file is not a voice backup";

fn manifest<R: Read + Seek>(zip: &mut ZipArchive<R>) -> Result<Manifest, String> {
    let entry = zip.by_name(MANIFEST).map_err(|_| NOT_VOICES.to_string())?;
    let mut text = String::new();
    entry
        .take(4096)
        .read_to_string(&mut text)
        .map_err(|_| NOT_VOICES.to_string())?;
    let manifest: Manifest = serde_json::from_str(&text).map_err(|_| NOT_VOICES.to_string())?;
    if manifest.version != 1 {
        return Err("this voice backup is from a newer version of the app".into());
    }
    Ok(manifest)
}

/// Puts the model's files in `dirs(model)`. Only the files the model is made
/// of are read from the zip, each checked as a download would be.
pub fn import<R: Read + Seek>(
    input: R,
    dirs: impl FnOnce(Model) -> std::path::PathBuf,
    mut on_file: impl FnMut(usize, usize),
) -> Result<Model, String> {
    let mut zip = ZipArchive::new(input).map_err(|_| NOT_VOICES.to_string())?;
    let model = manifest(&mut zip)?.model;
    unpack(&mut zip, &dirs(model), &assets(model), &mut on_file)?;
    Ok(model)
}

fn unpack<R: Read + Seek>(
    zip: &mut ZipArchive<R>,
    dir: &Path,
    assets: &[Asset],
    on_file: &mut impl FnMut(usize, usize),
) -> Result<(), String> {
    // Everything is checked before anything takes its place.
    let mut ready = Vec::new();
    let result = (|| {
        for (i, asset) in assets.iter().enumerate() {
            on_file(i + 1, assets.len());
            let path = asset.in_dir(dir);
            let part = install::part_of(&path);
            if let Some(parent) = part.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let mut entry = zip
                .by_name(&entry_name(asset))
                .map_err(|_| format!("{} is missing from the backup", asset.path.display()))?;
            let limit = asset.check.map_or(MAX_UNCHECKED, |(size, _)| size) + 1;
            let mut out = File::create(&part).map_err(|e| e.to_string())?;
            let copied =
                io::copy(&mut (&mut entry).take(limit), &mut out).map_err(|e| e.to_string())?;
            out.sync_all().map_err(|e| e.to_string())?;
            drop(out);
            ready.push(part.clone());
            let damaged = || format!("{} in the backup is damaged", asset.path.display());
            match asset.check {
                Some((size, sha256)) => {
                    if copied != size || install::hash(&part).map_err(|e| e.to_string())? != sha256
                    {
                        return Err(damaged());
                    }
                }
                None if copied == 0 || copied >= limit => return Err(damaged()),
                None => {}
            }
        }
        Ok(())
    })();
    if let Err(error) = result {
        for part in ready {
            let _ = fs::remove_file(part);
        }
        return Err(error);
    }
    for asset in assets {
        let path = asset.in_dir(dir);
        fs::rename(install::part_of(&path), &path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;
    use std::path::PathBuf;

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir()
            .join(format!("vieneu-pack-{}-{name}", std::process::id()))
            .join("tts-models");
        let _ = fs::remove_dir_all(dir.parent().unwrap());
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// The Nano voices without their weights, which a test cannot download:
    /// every file is made up, so only files without a check are real here.
    fn fake_install(dir: &Path, model: Model) {
        for asset in assets(model) {
            let path = asset.in_dir(dir);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(&path, b"voice").unwrap();
        }
    }

    #[test]
    fn says_which_model_a_backup_is_for() {
        let root = folder("which");
        let dir = root.join("zerotts");
        fake_install(&dir, Model::Zero);
        let mut zip = Cursor::new(Vec::new());
        let mut seen = 0;
        export(Model::Zero, &dir, &mut zip, |_, total| seen = total).unwrap();
        assert_eq!(seen, assets(Model::Zero).len());
        zip.set_position(0);
        assert_eq!(model_of(&mut zip).unwrap(), Model::Zero);
    }

    #[test]
    fn a_damaged_backup_leaves_the_voices_alone() {
        let root = folder("damaged");
        let dir = root.join("zerotts");
        fake_install(&dir, Model::Zero);
        let mut zip = Cursor::new(Vec::new());
        export(Model::Zero, &dir, &mut zip, |_, _| {}).unwrap();
        // The made-up weights fail their checks, as a damaged file would.
        let other = folder("damaged-other");
        zip.set_position(0);
        let error = import(zip, |_| other.join("zerotts"), |_, _| {}).unwrap_err();
        assert!(error.contains("damaged"), "{error}");
        let left: Vec<_> = walk(&other);
        assert!(left.is_empty(), "{left:?}");
        assert_eq!(fs::read(dir.join("zerotts-voices.bin")).unwrap(), b"voice");
    }

    #[test]
    fn checked_files_take_their_place() {
        use sha2::{Digest, Sha256};
        let sha = format!("{:x}", Sha256::digest(b"weights"));
        let sha: &'static str = Box::leak(sha.into_boxed_str());
        let made = |path: &str, shared, check| Asset {
            urls: vec![],
            path: path.into(),
            shared,
            check,
        };
        let assets = vec![
            made("model.gguf", false, Some((7, sha))),
            made("voices/a/ref_codes.txt", false, None),
            made("sea_g2p.bin", true, Some((7, sha))),
        ];
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        for (name, body) in [
            ("model.gguf", &b"weights"[..]),
            ("voices/a/ref_codes.txt", b"1 2 3"),
            ("shared/sea_g2p.bin", b"weights"),
            ("../../outside", b"never"),
        ] {
            zip.start_file(name, SimpleFileOptions::default()).unwrap();
            zip.write_all(body).unwrap();
        }
        let mut zip = ZipArchive::new(zip.finish().unwrap()).unwrap();
        let root = folder("checked");
        let dir = root.join("turbo");
        unpack(&mut zip, &dir, &assets, &mut |_, _| {}).unwrap();
        assert_eq!(fs::read(dir.join("model.gguf")).unwrap(), b"weights");
        assert_eq!(
            fs::read(dir.join("voices/a/ref_codes.txt")).unwrap(),
            b"1 2 3"
        );
        assert_eq!(fs::read(root.join("sea_g2p.bin")).unwrap(), b"weights");
        assert_eq!(walk(&root).len(), 3);
    }

    #[test]
    fn refuses_what_is_not_a_voice_backup() {
        assert!(model_of(Cursor::new(b"not a zip".to_vec())).is_err());
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        zip.start_file("book.epub", SimpleFileOptions::default())
            .unwrap();
        let zip = zip.finish().unwrap();
        assert_eq!(model_of(zip).unwrap_err(), NOT_VOICES);
    }

    fn walk(dir: &Path) -> Vec<PathBuf> {
        let mut found = Vec::new();
        for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
            if entry.path().is_dir() {
                found.extend(walk(&entry.path()));
            } else {
                found.push(entry.path());
            }
        }
        found
    }
}
