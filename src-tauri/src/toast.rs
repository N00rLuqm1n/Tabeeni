// SPDX-License-Identifier: MIT OR Apache-2.0

//! Custom frameless floating desktop toast window for Tabeeni.
//!
//! Renders as an independent transparent always-on-top Tauri window so alerts
//! appear even when Windows system notifications are turned off.

use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Emitter as _, LogicalPosition, Manager as _, Runtime, State, WebviewUrl,
    WebviewWindowBuilder,
};

use crate::error::IpcError;

const TOAST_LABEL: &str = "tabeeni-toast";
const MAIN_LABEL: &str = "main";
const TOAST_WIDTH: f64 = 380.0;
const TOAST_HEIGHT: f64 = 128.0;
const TOAST_MARGIN: f64 = 20.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ToastPayload {
    pub title: String,
    pub reason: String,
    pub poster_url: Option<String>,
    pub media_id: Option<i64>,
    pub media_type: Option<String>,
    pub position: Option<String>,
    pub duration_ms: Option<u64>,
}

#[derive(Default)]
pub(crate) struct ToastState {
    latest: Mutex<Option<ToastPayload>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenMediaEvent {
    id: i64,
    media_type: String,
}

/// Returns the latest queued toast payload for the toast webview.
#[tauri::command]
#[allow(
    clippy::needless_pass_by_value,
    reason = "Tauri passes managed state by value"
)]
pub(crate) fn get_toast_payload(state: State<'_, ToastState>) -> Option<ToastPayload> {
    state
        .latest
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
        .clone()
}

/// Closes the floating toast window if open.
#[tauri::command]
pub(crate) fn dismiss_custom_toast(app: AppHandle) {
    if let Some(win) = app.get_webview_window(TOAST_LABEL) {
        let _ = win.close();
    }
}

/// Opens the media item in the main window and dismisses the toast.
#[tauri::command]
pub(crate) fn open_toast_media(
    app: AppHandle,
    media_id: Option<i64>,
    media_type: Option<String>,
) {
    if let Some(win) = app.get_webview_window(TOAST_LABEL) {
        let _ = win.close();
    }
    if let Some(main) = app.get_webview_window(MAIN_LABEL) {
        let _ = main.show();
        let _ = main.unminimize();
        let _ = main.set_focus();
    }
    if let (Some(id), Some(mt)) = (media_id, media_type) {
        let _ = app.emit_to(
            MAIN_LABEL,
            "tabeeni-open-media",
            OpenMediaEvent { id, media_type: mt },
        );
    }
}

fn compute_position<R: Runtime>(app: &AppHandle<R>, side: &str) -> (f64, f64) {
    let fallback = (24.0, 24.0);
    let monitor = app
        .get_webview_window(MAIN_LABEL)
        .and_then(|win| win.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return fallback;
    };
    let scale = monitor.scale_factor();
    let work = monitor.work_area();
    let wx = f64::from(work.position.x) / scale;
    let wy = f64::from(work.position.y) / scale;
    let ww = f64::from(work.size.width) / scale;
    let wh = f64::from(work.size.height) / scale;

    let x = if side == "bottom-left" {
        wx + TOAST_MARGIN
    } else {
        (wx + ww - TOAST_WIDTH - TOAST_MARGIN).max(wx + TOAST_MARGIN)
    };
    let y = (wy + wh - TOAST_HEIGHT - TOAST_MARGIN).max(wy + TOAST_MARGIN);
    (x, y)
}

/// Creates (or updates) the floating frameless desktop toast overlay.
#[tauri::command]
pub(crate) async fn show_custom_toast(
    app: AppHandle,
    state: State<'_, ToastState>,
    payload: ToastPayload,
) -> Result<(), IpcError> {
    let side = payload
        .position
        .as_deref()
        .unwrap_or("bottom-right")
        .to_owned();
    {
        let mut slot = state
            .latest
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        *slot = Some(payload.clone());
    }

    let (x, y) = compute_position(&app, &side);
    if let Some(existing) = app.get_webview_window(TOAST_LABEL) {
        let _ = existing.set_position(LogicalPosition::new(x, y));
        let _ = existing.show();
        let _ = app.emit_to(TOAST_LABEL, "tabeeni-toast-updated", payload);
        return Ok(());
    }

    let url = WebviewUrl::App("index.html?toast=1".into());
    WebviewWindowBuilder::new(&app, TOAST_LABEL, url)
        .title("Tabeeni Notification")
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .focused(false)
        .shadow(false)
        .inner_size(TOAST_WIDTH, TOAST_HEIGHT)
        .position(x, y)
        .build()
        .map_err(|e| IpcError::internal(&e))?;

    Ok(())
}
