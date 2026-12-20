ALTER TABLE `expense_categories`
  ADD COLUMN `created_by` bigint unsigned DEFAULT NULL AFTER `is_active`,
  ADD KEY `idx_expense_category_created_by` (`created_by`),
  ADD CONSTRAINT `fk_expense_category_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT;
