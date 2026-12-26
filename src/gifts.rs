//! Gifts are free for now. Ids must match mobile/gifts.ts. Test alone: rustc --test src/gifts.rs
pub fn price(id: u64) -> Option<u64> {
    (id < 40).then_some(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn prices() {
        assert_eq!(price(0), Some(0));
        assert_eq!(price(39), Some(0));
        assert_eq!(price(40), None);
    }
}
