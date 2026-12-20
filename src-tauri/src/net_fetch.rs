// SPDX-License-Identifier: MIT OR Apache-2.0

//! Isolated HTTP fetch commands for Stremio addon manifests, catalogs, and streams.
//!
//! Kept separate from the torrent/swarm engine so external HTTP requests never
//! touch or alter core streaming logic.

use std::collections::HashMap;
use std::sync::OnceLock;
use std::time::Duration;

use reqwest::{Client, Method, Response};
use serde::Serialize;
use url::Url;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const MAX_RESPONSE_BYTES: usize = 16 * 1024 * 1024;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct HttpResponseDto {
    status: u16,
    ok: bool,
    body: String,
}

fn shared_client() -> Result<&'static Client, String> {
    static CLIENT: OnceLock<Client> = OnceLock::new();
    if let Some(client) = CLIENT.get() {
        return Ok(client);
    }
    let built = Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .user_agent("Tabeeni/0.3.5 (StremioAddonClient)")
        .build()
        .map_err(|e| format!("failed to build HTTP client: {e}"))?;
    let _ = CLIENT.set(built);
    Ok(CLIENT.get().expect("client initialized"))
}

async fn read_bounded_bytes(response: Response) -> Result<Vec<u8>, String> {
    if let Some(len) = response.content_length()
        && len > MAX_RESPONSE_BYTES as u64
    {
        return Err("response exceeded 16 MiB limit".to_owned());
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("failed reading response body: {e}"))?;
    if bytes.len() > MAX_RESPONSE_BYTES {
        return Err("response exceeded 16 MiB limit".to_owned());
    }
    Ok(bytes.to_vec())
}

fn validate_http_url(raw: &str) -> Result<Url, String> {
    let parsed = Url::parse(raw.trim()).map_err(|e| format!("invalid URL: {e}"))?;
    match parsed.scheme() {
        "http" | "https" => Ok(parsed),
        other => Err(format!("unsupported URL scheme: {other}")),
    }
}

/// Fetches a remote HTTP(S) URL and returns its response body as UTF-8 text.
#[tauri::command]
pub(crate) async fn fetch_url_text(url: String) -> Result<String, String> {
    let parsed = validate_http_url(&url)?;
    let client = shared_client()?;
    let response = client
        .get(parsed)
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status().as_u16()));
    }
    let bytes = read_bounded_bytes(response).await?;
    String::from_utf8(bytes).map_err(|e| format!("invalid UTF-8 response: {e}"))
}

/// Fetches a remote HTTP(S) URL and returns its raw response bytes.
#[tauri::command]
pub(crate) async fn fetch_url_bytes(url: String) -> Result<Vec<u8>, String> {
    let parsed = validate_http_url(&url)?;
    let client = shared_client()?;
    let response = client
        .get(parsed)
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status().as_u16()));
    }
    read_bounded_bytes(response).await
}

/// Performs an HTTP(S) GET or POST request via Rust `reqwest` (bypasses WebView2 CORS).
#[tauri::command]
pub(crate) async fn http_request(
    url: String,
    method: Option<String>,
    headers: Option<HashMap<String, String>>,
    body: Option<String>,
) -> Result<HttpResponseDto, String> {
    let parsed = validate_http_url(&url)?;
    let verb = match method
        .as_deref()
        .unwrap_or("GET")
        .trim()
        .to_ascii_uppercase()
        .as_str()
    {
        "GET" => Method::GET,
        "POST" => Method::POST,
        other => return Err(format!("unsupported HTTP method: {other}")),
    };
    let client = shared_client()?;
    let mut req = client.request(verb, parsed);
    if let Some(hdrs) = headers {
        for (k, v) in hdrs {
            req = req.header(k, v);
        }
    }
    if let Some(payload) = body {
        req = req.body(payload);
    }
    let response = req
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    let status = response.status();
    let bytes = read_bounded_bytes(response).await?;
    let text = String::from_utf8_lossy(&bytes).into_owned();
    Ok(HttpResponseDto {
        status: status.as_u16(),
        ok: status.is_success(),
        body: text,
    })
}
