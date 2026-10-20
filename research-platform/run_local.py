"""Explicit loopback-only local reference runner; not a cloud deployment entrypoint."""
import argparse
from pathlib import Path
import uvicorn
from backend.app import create_app

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--database', required=True, help='Explicit persistent SQLite path outside source')
    args = parser.parse_args()
    root = Path(__file__).resolve().parent
    database = Path(args.database).resolve()
    if database.is_relative_to(root):
        parser.error('Keep the development database outside the source/package tree.')
    app = create_app(db_path=str(database), seed_path=str(root/'data'/'seed.json'), frontend_dir=str(root/'frontend'), origin='http://127.0.0.1:8765')
    uvicorn.run(app, host='127.0.0.1', port=8765, access_log=False)

if __name__ == '__main__':
    main()
