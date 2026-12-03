-- PC Inventory database for MySQL / MariaDB (import this file in phpMyAdmin)
CREATE DATABASE IF NOT EXISTS pc_inventory CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE pc_inventory;

CREATE TABLE IF NOT EXISTS departments (
  id   INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS pcs (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  asset_tag      VARCHAR(60)  NOT NULL,
  department_id  INT UNSIGNED NOT NULL,
  user_name      VARCHAR(120) NOT NULL DEFAULT '',
  date_deployed  DATE NOT NULL,
  status         ENUM('active','pulled_out','disposed') NOT NULL DEFAULT 'active',
  status_date    DATE NULL,
  remarks        TEXT NULL,
  monitor        VARCHAR(160) NOT NULL DEFAULT '',
  monitor_cond   VARCHAR(20)  NOT NULL DEFAULT '',
  mouse          VARCHAR(160) NOT NULL DEFAULT '',
  mouse_cond     VARCHAR(20)  NOT NULL DEFAULT '',
  keyboard       VARCHAR(160) NOT NULL DEFAULT '',
  keyboard_cond  VARCHAR(20)  NOT NULL DEFAULT '',
  avr            VARCHAR(160) NOT NULL DEFAULT '',
  avr_cond       VARCHAR(20)  NOT NULL DEFAULT '',
  ups            VARCHAR(160) NOT NULL DEFAULT '',
  ups_cond       VARCHAR(20)  NOT NULL DEFAULT '',
  processor      VARCHAR(160) NOT NULL DEFAULT '',
  ram            VARCHAR(160) NOT NULL DEFAULT '',
  storage_type   VARCHAR(20)  NOT NULL DEFAULT '',
  other_details  VARCHAR(255) NOT NULL DEFAULT '',
  cpu_cond       VARCHAR(20)  NOT NULL DEFAULT '',
  INDEX (department_id), INDEX (status), INDEX (date_deployed),
  CONSTRAINT fk_pc_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS history (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  pc_id      INT UNSIGNED NOT NULL,
  action     VARCHAR(80)  NOT NULL,
  detail     VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (pc_id),
  CONSTRAINT fk_hist_pc FOREIGN KEY (pc_id) REFERENCES pcs(id) ON DELETE CASCADE
) ENGINE=InnoDB;
