"""Managed finance item categories and backwards compatible inventory migration."""
import sqlite3
import unittest

from modules.finance_item import (
    CategoryInUseError,
    create_category,
    create_item,
    delete_category,
    ensure_schema,
    list_categories,
    list_items,
    update_category,
)


class FinanceItemCategoryTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        # Legacy inventory stores only the category label.
        self.db.executescript("""
        CREATE TABLE finance_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE,
          category TEXT NOT NULL DEFAULT '', fullname TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '', unit TEXT NOT NULL DEFAULT 'cái',
          course_ids TEXT NOT NULL DEFAULT '', branch TEXT NOT NULL DEFAULT '',
          quantity INTEGER NOT NULL DEFAULT 0, sale_price INTEGER NOT NULL DEFAULT 0,
          price_adjustment INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'Hoạt động', start_date TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        INSERT INTO finance_items(code,category,fullname,branch,quantity,created_at,updated_at)
          VALUES ('LEGACY-1','Học liệu','Sách cũ','Trung tâm Demo',4,'now','now');
        """)
        ensure_schema(self.db)

    def tearDown(self):
        self.db.close()

    def test_migration_links_legacy_category_without_changing_inventory(self):
        categories = list_categories(self.db)
        self.assertEqual(len(categories), 1)
        self.assertEqual(categories[0]["name"], "Học liệu")
        self.assertTrue(categories[0]["code"].startswith("CT-LEGACY-"))
        item = list_items(self.db)[0]
        self.assertEqual(item["category"], "Học liệu")
        self.assertEqual(item["quantity"], 4)
        self.assertEqual(item["category_id"], categories[0]["id"])

    def test_category_crud_updates_labels_and_prevents_deleting_in_use_category(self):
        category_id = list_categories(self.db)[0]["id"]
        original = dict(list_categories(self.db)[0])
        update_category(self.db, category_id, {
            **original, "name": "Tài liệu học tập", "description": "Sách và học liệu",
        })
        self.assertEqual(list_items(self.db)[0]["category"], "Tài liệu học tập")
        with self.assertRaisesRegex(ValueError, "Không thể đổi trung tâm"):
            update_category(self.db, category_id, {**original, "branch": "Trung tâm khác"})
        with self.assertRaises(CategoryInUseError):
            delete_category(self.db, category_id)

        unused_id = create_category(self.db, {
            "name": "Thiết bị", "branch": "Trung tâm Demo", "description": "Máy móc",
        })
        created = next(row for row in list_categories(self.db) if row["id"] == unused_id)
        self.assertRegex(created["code"], r"^CT-[A-F0-9]{8}$")
        delete_category(self.db, unused_id)
        self.assertNotIn(unused_id, [row["id"] for row in list_categories(self.db)])

    def test_first_item_uses_selected_category_and_safe_default_unit(self):
        category_id = list_categories(self.db)[0]["id"]
        item_id = create_item(self.db, {
            "code": "FIRST-ITEM", "fullname": "Sách ngữ pháp", "category_id": category_id,
            "branch": "Trung tâm Demo", "quantity": 0,
        })
        item = next(row for row in list_items(self.db) if row["id"] == item_id)
        self.assertEqual(item["category"], "Học liệu")
        self.assertEqual(item["category_id"], category_id)
        self.assertEqual(item["unit"], "cái")

    def test_staff_can_manage_but_cannot_delete_categories(self):
        category_id = create_category(self.db, {
            "name": "Tài liệu", "branch": "Trung tâm Demo",
        }, role="STAFF")
        with self.assertRaises(PermissionError):
            delete_category(self.db, category_id, role="STAFF")

    def test_missing_category_reference_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "Danh mục không còn tồn tại"):
            create_item(self.db, {
                "code": "BAD-CATEGORY", "fullname": "Sách", "category_id": "999",
            })


if __name__ == "__main__":
    unittest.main()
