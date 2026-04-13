#!/bin/bash
# AI Workstation — Daily Backup Script
# Usage: ./backup.sh (add to cron for daily runs)

DATA_DIR="${DATA_DIR:-$HOME/ai-workstation-data}"
BACKUP_DIR="$DATA_DIR/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_NAME="backup_$TIMESTAMP"

mkdir -p "$BACKUP_DIR"

echo "Backing up AI Workstation data..."

# SQLite backup (safe online backup)
if [ -f "$DATA_DIR/workstation.db" ]; then
    sqlite3 "$DATA_DIR/workstation.db" ".backup '$BACKUP_DIR/${BACKUP_NAME}_db.sqlite'"
    echo "[✓] Database backed up"
else
    echo "[~] No database to back up"
fi

# Chroma backup (copy directory)
if [ -d "$DATA_DIR/chroma" ]; then
    tar -czf "$BACKUP_DIR/${BACKUP_NAME}_chroma.tar.gz" -C "$DATA_DIR" chroma
    echo "[✓] ChromaDB backed up"
else
    echo "[~] No ChromaDB to back up"
fi

# Clean up backups older than 7 days
find "$BACKUP_DIR" -name "backup_*" -mtime +7 -delete 2>/dev/null
echo "[✓] Old backups cleaned (keeping 7 days)"

echo "Backup complete: $BACKUP_DIR/$BACKUP_NAME*"
