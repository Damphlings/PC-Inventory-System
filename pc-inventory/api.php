<?php
// ---- Database settings (XAMPP defaults) ----
const DB_HOST = 'localhost', DB_NAME = 'pc_inventory', DB_USER = 'root', DB_PASS = '';

function out($d) { header('Content-Type: application/json'); echo json_encode($d); exit; }
try {
  $db = new PDO('mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS,
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
} catch (PDOException $e) {
  http_response_code(500);
  out(['error' => 'Cannot connect to MySQL. Import database.sql in phpMyAdmin and check the settings at the top of api.php.']);
}

$F = ['asset_tag','department_id','user_name','date_deployed','monitor','monitor_cond','mouse','mouse_cond','keyboard','keyboard_cond',
      'avr','avr_cond','ups','ups_cond','processor','ram','storage_type','other_details','cpu_cond'];
// age in years: until today if in service, otherwise until the date it left service
$SEL = "SELECT p.*, d.name AS department,
 ROUND(DATEDIFF(CASE WHEN p.status='active' OR p.status_date IS NULL THEN CURDATE() ELSE p.status_date END, p.date_deployed)/365.25, 2) AS age
 FROM pcs p LEFT JOIN departments d ON d.id=p.department_id";

function q($sql, $p = []) { global $db; $s = $db->prepare($sql); $s->execute($p); return $s; }
function log_h($id, $a, $d = '') { q("INSERT INTO history(pc_id,action,detail) VALUES(?,?,?)", [$id, $a, $d]); }
function dname($id) { return q("SELECT name FROM departments WHERE id=?", [$id])->fetchColumn(); }
function rows($r) { foreach ($r as &$x) $x['age'] = (float)$x['age']; return $r; }

$a  = $_GET['action'] ?? '';
$in = json_decode(file_get_contents('php://input'), true) ?? [];

try {
  switch ($a) {
    case 'list':
      out(['pcs' => rows(q("$SEL ORDER BY p.date_deployed ASC")->fetchAll()),
           'departments' => q("SELECT * FROM departments ORDER BY name")->fetchAll()]);

    case 'save_pc':
      if (empty($in['department_id']) || empty($in['date_deployed'])) throw new Exception('Department and date deployed are required.');
      $v = array_map(fn($f) => trim($in[$f] ?? ''), $F);
      if (!empty($in['id'])) {
        q("UPDATE pcs SET " . implode(',', array_map(fn($f) => "$f=?", $F)) . " WHERE id=?", [...$v, $in['id']]);
        log_h($in['id'], 'Edited');
      } else {
        q("INSERT INTO pcs(" . implode(',', $F) . ") VALUES(" . implode(',', array_fill(0, count($F), '?')) . ")", $v);
        log_h($db->lastInsertId(), 'Added', 'Deployed to ' . dname($in['department_id']));
      }
      out(['ok' => 1]);

    case 'delete_pc': // history rows are removed automatically (ON DELETE CASCADE)
      q("DELETE FROM pcs WHERE id=?", [$in['id']]); out(['ok' => 1]);

    case 'transfer':
      $old = q("SELECT department_id FROM pcs WHERE id=?", [$in['id']])->fetchColumn();
      q("UPDATE pcs SET department_id=?, user_name=? WHERE id=?", [$in['department_id'], trim($in['user_name'] ?? ''), $in['id']]);
      log_h($in['id'], 'Transferred', dname($old) . ' → ' . dname($in['department_id']));
      out(['ok' => 1]);

    case 'set_status':
      if (!in_array($in['status'], ['active', 'pulled_out', 'disposed'])) throw new Exception('Invalid status.');
      q("UPDATE pcs SET status=?, status_date=?, remarks=? WHERE id=?",
        [$in['status'], $in['status_date'] ?: date('Y-m-d'), trim($in['remarks'] ?? ''), $in['id']]);
      log_h($in['id'], 'Status: ' . $in['status'], trim($in['remarks'] ?? ''));
      out(['ok' => 1]);

    case 'history':
      out(q("SELECT action,detail,created_at FROM history WHERE pc_id=? ORDER BY id DESC", [$_GET['id']])->fetchAll());

    case 'add_dept':
      $n = trim($in['name'] ?? ''); if ($n === '') throw new Exception('Enter a department name.');
      try { q("INSERT INTO departments(name) VALUES(?)", [$n]); }
      catch (PDOException $e) { throw new Exception($e->getCode() == 23000 ? 'That department already exists.' : $e->getMessage()); }
      out(['ok' => 1]);

    case 'delete_dept':
      if (q("SELECT COUNT(*) FROM pcs WHERE department_id=?", [$in['id']])->fetchColumn() > 0)
        throw new Exception('This department still has PCs. Transfer or delete them first.');
      q("DELETE FROM departments WHERE id=?", [$in['id']]); out(['ok' => 1]);

    case 'export': // CSV report; filters: dept, status (active|pulled_out|disposed|due)
      $w = []; $p = [];
      if (!empty($_GET['dept'])) { $w[] = 'p.department_id=?'; $p[] = $_GET['dept']; }
      $s = $_GET['status'] ?? '';
      if ($s === 'due') $w[] = "p.status='active' AND DATEDIFF(CURDATE(), p.date_deployed) > 5*365.25";
      elseif ($s) { $w[] = 'p.status=?'; $p[] = $s; }
      $r = rows(q("$SEL" . ($w ? ' WHERE ' . implode(' AND ', $w) : '') . " ORDER BY d.name, p.date_deployed", $p)->fetchAll());
      header('Content-Type: text/csv; charset=utf-8'); header('Content-Disposition: attachment; filename="pc-inventory-' . date('Y-m-d') . '.csv"');
      $o = fopen('php://output', 'w'); fwrite($o, "\xEF\xBB\xBF"); // BOM so Excel reads UTF-8
      fputcsv($o, ['Asset Tag','Department','Current User','Date Deployed','Years in Service','Status','Replacement','Monitor','Monitor Cond.','Mouse','Mouse Cond.','Keyboard','Keyboard Cond.','AVR','AVR Cond.','UPS','UPS Cond.','Processor','RAM','Storage','Other Details','CPU Cond.','Status Date','Remarks']);
      foreach ($r as $x) fputcsv($o, [$x['asset_tag'],$x['department'],$x['user_name'],$x['date_deployed'],$x['age'],$x['status'],
        ($x['status']==='active' && $x['age']>5) ? 'Recommended' : '',$x['monitor'],$x['monitor_cond'],$x['mouse'],$x['mouse_cond'],
        $x['keyboard'],$x['keyboard_cond'],$x['avr'],$x['avr_cond'],$x['ups'],$x['ups_cond'],$x['processor'],$x['ram'],
        $x['storage_type'],$x['other_details'],$x['cpu_cond'],$x['status_date'],$x['remarks']]);
      exit;

    default: throw new Exception('Unknown action.');
  }
} catch (Exception $e) { http_response_code(400); out(['error' => $e->getMessage()]); }