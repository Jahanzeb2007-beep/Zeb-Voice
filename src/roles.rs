//! Who may send coins to whom. Test alone: rustc --test src/roles.rs

pub const OFFICIAL: &str = "official";
pub const OFFICIAL_SELLER: &str = "official_seller";
pub const SELLER: &str = "seller";
/// What an account with endless coins is shown.
pub const ENDLESS: u64 = 999_999_999_999_999;

pub fn endless(role: &str) -> bool { role == OFFICIAL || role == OFFICIAL_SELLER }

pub fn can_send(from: &str, to: &str) -> bool {
    match from {
        OFFICIAL => true,
        OFFICIAL_SELLER => to == SELLER || to.is_empty(),
        SELLER => to.is_empty(),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rules() {
        assert!(can_send(OFFICIAL, OFFICIAL_SELLER) && can_send(OFFICIAL_SELLER, SELLER) && can_send(SELLER, ""));
        assert!(!can_send("", "") && !can_send(SELLER, SELLER) && !can_send(OFFICIAL_SELLER, OFFICIAL));
        assert!(endless(OFFICIAL_SELLER) && !endless(SELLER));
    }
}
