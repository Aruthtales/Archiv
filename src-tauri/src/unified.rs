//! Experimental M5 unified activity: in-memory recent notifications and
//! per-account unread totals, fed only by notifications/badges (no DOM scrape).
use crate::accounts::{self, Service};
use serde::Serialize;
use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize)]
pub struct RecentItem {
    pub id: String,
    pub account_id: String,
    pub account_name: String,
    pub service: Service,
    pub title: String,
    pub body: String,
    pub time: u64,
}

#[derive(Default)]
pub struct UnifiedRecent {
    items: Mutex<VecDeque<RecentItem>>,
    seq: AtomicU64,
}

/// Append a delivered page notification to the in-memory unified feed.
/// Content stays in memory only and is capped; nothing is written to disk.
pub fn record(app: &AppHandle, label: &str, title: &str, body: &str) {
    let Some(id) = accounts::id_from_label(label) else {
        return;
    };
    let Some(account) = accounts::load(app)
        .accounts
        .into_iter()
        .find(|a| a.id == id)
    else {
        return;
    };
    let state = app.state::<UnifiedRecent>();
    let seq = state.seq.fetch_add(1, Ordering::Relaxed) + 1;
    let item = RecentItem {
        id: format!("recent-{seq}"),
        account_id: account.id,
        account_name: account.name,
        service: account.service,
        title: title.chars().take(200).collect(),
        body: body.chars().take(500).collect(),
        time: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs(),
    };
    push_item(&state.items, item);
    refresh_window(app);
}

/// Keep at most 50 recent items, oldest dropped first.
fn push_item(items: &Mutex<VecDeque<RecentItem>>, item: RecentItem) {
    let mut items = crate::lock::guard(items);
    items.push_back(item);
    while items.len() > 50 {
        items.pop_front();
    }
}

/// Most recent first.
pub fn list(app: &AppHandle) -> Vec<RecentItem> {
    let state = app.state::<UnifiedRecent>();
    let items = crate::lock::guard(&state.items);
    items.iter().rev().cloned().collect()
}

pub fn clear(app: &AppHandle) {
    let state = app.state::<UnifiedRecent>();
    crate::lock::guard(&state.items).clear();
    refresh_window(app);
}

fn refresh_window(app: &AppHandle) {
    if let Some(view) = app.get_webview("unified") {
        let _ = view.eval("window.refresh && window.refresh()");
    }
}

#[cfg(test)]
mod tests {
    use super::{push_item, RecentItem};
    use crate::accounts::Service;
    use std::collections::VecDeque;
    use std::sync::Mutex;
    fn item(n: u64) -> RecentItem {
        RecentItem {
            id: format!("recent-{n}"),
            account_id: "default".into(),
            account_name: "Me".into(),
            service: Service::WhatsApp,
            title: "Bob".into(),
            body: "hi".into(),
            time: n,
        }
    }
    #[test]
    fn recent_feed_is_bounded_to_fifty() {
        let items = Mutex::new(VecDeque::new());
        for n in 1..=55 {
            push_item(&items, item(n));
        }
        let items = items.lock().unwrap();
        assert_eq!(items.len(), 50);
        assert_eq!(items.front().unwrap().id, "recent-6");
        assert_eq!(items.back().unwrap().id, "recent-55");
    }
}
