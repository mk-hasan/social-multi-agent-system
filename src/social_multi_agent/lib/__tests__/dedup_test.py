import tempfile
from pathlib import Path

from social_multi_agent.adapters.sql_database import AgentDatabase
from social_multi_agent.services.dedup import UrlDedupService


def test_dedup_skips_second_submit() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        db = AgentDatabase(Path(tmp) / "agent.db")
        dedup = UrlDedupService(db)
        url = "https://www.shwapno.com/test-product-1"
        assert not dedup.check(url).skip
        dedup.record(url, workflow_status="inserted", price_entry_id="entry_1")
        second = dedup.check(url)
        assert second.skip
        assert second.existing_price_entry_id == "entry_1"
