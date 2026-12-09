"""Command-line entry point."""
import logging
from ai_manager.claude_client import ClaudeEventAI
from ai_manager.config import load_settings
from ai_manager.pipeline import EventIngestionPipeline
from ai_manager.storage import JsonEventStore


def main():
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    settings = load_settings()
    ai = ClaudeEventAI(
        settings.api_key, settings.haiku_model, settings.sonnet_model
    )
    store = JsonEventStore(settings.output_dir)
    pipeline = EventIngestionPipeline(settings, ai, store)
    paths = pipeline.run()
    print(f"\nFinished. Saved {len(paths)} event JSON file(s) to {settings.output_dir}/")
    for path in paths:
        print(f" - {path}")


if __name__ == "__main__":
    main()
