use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use luna_core::error::{AppError, AppResult, ErrorCode};
use std::fs;
use std::path::Path;

const MAX_IMAGE_BYTES: usize = 5 * 1024 * 1024;
const ALLOWED_EXTS: &[&str] = &["png", "jpg", "webp"];

fn detect_image_extension(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some("png");
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("jpg");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("webp");
    }
    None
}

pub fn save_wallpaper_data_url(
    app_data_dir: &Path,
    user_id: &str,
    data_url_or_base64: &str,
) -> AppResult<String> {
    if user_id.contains('/') || user_id.contains('\\') || user_id.contains("..") {
        return Err(AppError::new(ErrorCode::Sys002));
    }

    let (declared_mime, raw_b64) = if let Some(rest) = data_url_or_base64.strip_prefix("data:") {
        let mut parts = rest.splitn(2, ";base64,");
        let mime_part = parts.next().unwrap_or("");
        let b64_part = parts
            .next()
            .ok_or_else(|| AppError::new(ErrorCode::Settings002))?;
        (mime_part, b64_part)
    } else {
        ("image/png", data_url_or_base64)
    };

    if !matches!(declared_mime, "image/png" | "image/jpeg" | "image/jpg" | "image/webp") {
        return Err(AppError::new(ErrorCode::Settings002));
    }

    let bytes = STANDARD
        .decode(raw_b64.trim())
        .map_err(|_| AppError::new(ErrorCode::Settings002))?;

    if bytes.is_empty() || bytes.len() > MAX_IMAGE_BYTES {
        return Err(AppError::new(ErrorCode::Settings002));
    }

    let ext = detect_image_extension(&bytes)
        .ok_or_else(|| AppError::new(ErrorCode::Settings002))?;

    let wallpapers_dir = app_data_dir.join("wallpapers");
    fs::create_dir_all(&wallpapers_dir).map_err(|_| AppError::new(ErrorCode::Db002))?;

    for candidate in ALLOWED_EXTS {
        if *candidate != ext {
            let old_path = wallpapers_dir.join(format!("{}.{}", user_id, candidate));
            if old_path.exists() {
                let _ = fs::remove_file(old_path);
            }
        }
    }

    let file_name = format!("{}.{}", user_id, ext);
    let target_path = wallpapers_dir.join(&file_name);
    fs::write(&target_path, bytes).map_err(|_| AppError::new(ErrorCode::Db002))?;

    Ok(format!("wallpapers/{}", file_name))
}

pub fn read_wallpaper_data_url(app_data_dir: &Path, relative_path: &str) -> Option<String> {
    let clean = relative_path.trim_start_matches('/');
    if clean.contains("..") {
        return None;
    }
    let full_path = app_data_dir.join(clean);
    let bytes = fs::read(&full_path).ok()?;
    let ext = full_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("png")
        .to_lowercase();
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        _ => "image/png",
    };
    Some(format!("data:{};base64,{}", mime, STANDARD.encode(bytes)))
}
