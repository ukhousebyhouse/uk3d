<?php
// "24 doors, 24 towns" (Advent no mapa): 1 cidade por dia, 1–24 dez, com um baú dourado. Usado por api/conto.php.
// A lista das cidades fica em privato/porte.json (nunca no site: senão dá para ver as portas seguintes):
//   { "inizio": "2026-12-01", "crediti": 10, "citta": ["istat do dia 1", "dia 2", ... "dia 24"] }
// Se uma loja comprou o dia (data/natale.json "avvento"), a porta do dia é a cidade dessa loja.
// Pegadas: conta["porte"] = ["2026-12-01", ...]; CARTELLA/conti/porte-AAAA-MM-DD.txt guarda os @ (1 por @ por dia).
declare(strict_types=1);
if (realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === __FILE__) { http_response_code(404); exit; }

// PORTE_OGGI: só existe na cópia de teste (config.php de teste), nunca no site
function porte_oggi(): string { return defined('PORTE_OGGI') ? (string)PORTE_OGGI : conti_oggi(); }

function porte_giorno(string $g): ?array {
    $c = json_decode((string)@file_get_contents(dirname(CARTELLA) . '/porte.json'), true);
    if (!is_array($c) || empty($c['citta']) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $g)) return null;
    $n = (int)round((strtotime("$g 12:00 UTC") - strtotime("{$c['inizio']} 12:00 UTC")) / 86400) + 1;
    if ($n < 1 || $n > count($c['citta'])) return null;
    $p = ['giorno' => $g, 'n' => $n, 'istat' => (string)$c['citta'][$n - 1], 'crediti' => (int)($c['crediti'] ?? 10), 'totale' => count($c['citta'])];
    $nat = json_decode((string)@file_get_contents(__DIR__ . '/../data/natale.json'), true) ?: [];
    $loja = (string)($nat['avvento'][$g] ?? '');
    if ($loja !== '') {
        $neg = json_decode((string)@file_get_contents(dirname(CARTELLA) . '/config-gioco/commerci.json'), true) ?: [];
        foreach ($neg as $x) if (($x['id'] ?? '') === $loja && !empty($x['istat'])) { $p['istat'] = (string)$x['istat']; $p['negozio'] = $loja; }
    }
    return $p;
}
// o que o navegador recebe: a porta de hoje + as cidades dos dias que já passaram (as próximas ficam em segredo)
function porte_pubblica(): ?array {
    $p = porte_giorno(porte_oggi());
    if (!$p) return null;
    $passate = [];
    for ($k = $p['n'] - 1, $g = $p['giorno']; $k >= 1; $k--) { $g = conti_ieri($g); $x = porte_giorno($g); if ($x) $passate[] = ['n' => $x['n'], 'giorno' => $g, 'istat' => $x['istat']]; }
    return $p + ['passate' => array_reverse($passate)];
}
// abre a porta de hoje: [resultado, erro]
function porte_apri(string $id, array $u, string $istat): array {
    $conta = (string)($u['conta'] ?? '');
    if ($conta === '') return [null, 'Link your Instagram first to open the door.'];
    if (!conti_tem_casa($conta)) return [null, "@$conta hasn't got a house on the map any more."];
    $p = porte_giorno(porte_oggi());
    if (!$p) return [null, 'There isn’t a door to open today.'];
    if ($istat !== $p['istat']) return [null, 'That door has closed: today’s door is in another town.'];
    $g = $p['giorno'];
    $dono = !empty($u['proprietario']);   // dono testa com a casa de qualquer jogador: não pode gastar a porta dele
    $f = fopen(conti_dir() . "/porte-$g.txt", 'c+');
    if (!$f || !flock($f, LOCK_EX)) return [null, 'Please try again in a moment.'];
    $ja = !$dono && str_contains("\n" . stream_get_contents($f), "\n$conta\n");
    $r = $ja ? null : conti_modifica($id, function (array &$u) use ($g, $p, $conta) {
        $l = (array)($u['porte'] ?? []);
        if (in_array($g, $l, true)) return null;
        $l[] = $g; $u['porte'] = array_values($l);
        conti_movimento($u, $p['crediti'], 'porta', "$conta $g");
        return ['crediti' => $p['crediti'], 'n' => $p['n'], 'aperte' => count($l)];
    });
    if ($r && !$dono) { fseek($f, 0, SEEK_END); fwrite($f, "$conta\n"); }
    flock($f, LOCK_UN); fclose($f);
    return [$r ?? ['gia' => true, 'n' => $p['n']], null];
}
