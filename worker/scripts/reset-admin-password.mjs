// ============================================================
// Restablece la contrasena de un admin de forma atomica:
// genera un ADMIN_PEPPER nuevo, lo guarda en el Worker por stdin (sin portapapeles
// ni consola), calcula el hash con ESE mismo pepper y actualiza D1.
//
// Uso (PowerShell):
//   $env:ADMIN_NEW_PASSWORD = Read-Host "Nueva contrasena del admin"
//   pnpm --filter worker reset-admin-password
//   Remove-Item Env:ADMIN_NEW_PASSWORD
//
// Opciones: --env production|staging (por defecto production), --username admin,
//           --dry-run (no toca Cloudflare; solo verifica el calculo).
//
// Nota: rotar el pepper invalida las contrasenas de TODOS los admins.
// ============================================================
import { spawnSync } from 'node:child_process'
import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto'
import { rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PBKDF2_ITERATIONS = 100_000
const SALT_LENGTH = 32
const MIN_PASSWORD_LENGTH = 12
const DATABASES = { production: 'bap-shop-db', staging: 'bap-shop-db-staging-copy' }

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}

const envName = option('env', 'production')
const username = option('username', 'admin').trim()
const dryRun = args.includes('--dry-run')
const password = process.env.ADMIN_NEW_PASSWORD

if (!DATABASES[envName]) fail(`Entorno desconocido: ${envName}`)
if (!password) {
  fail('Falta ADMIN_NEW_PASSWORD. Ejemplo:\n  $env:ADMIN_NEW_PASSWORD = Read-Host "Nueva contrasena del admin"')
}
if (password.length < MIN_PASSWORD_LENGTH) fail(`La contrasena debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`)
if (password !== password.trim()) fail('La contrasena no puede empezar ni terminar con espacios.')
if (password.toLowerCase().includes(username.toLowerCase())) fail('La contrasena no puede contener el nombre de usuario.')

const pepper = randomBytes(32).toString('hex')
const salt = randomBytes(SALT_LENGTH)
const derive = (saltBytes) => pbkdf2Sync(`${pepper}:${password}`, saltBytes, PBKDF2_ITERATIONS, 32, 'sha256')
const hash = derive(salt)
const storedHash = `pbkdf2$${salt.toString('hex')}$${hash.toString('hex')}`

// Autoverificacion: el hash guardado se valida igual que en el Worker (pepper:password).
const [, saltHex, hashHex] = storedHash.split('$')
if (!timingSafeEqual(derive(Buffer.from(saltHex, 'hex')), Buffer.from(hashHex, 'hex'))) {
  fail('La autoverificacion del hash fallo. No se cambio nada.')
}

console.log(`Entorno: ${envName} | Usuario: ${username}${dryRun ? ' | DRY-RUN' : ''}`)

if (dryRun) {
  console.log('OK: pepper y hash generados y verificados. No se modifico Cloudflare.')
  process.exit(0)
}

// 1) Guardar el pepper en el Worker pasandolo por stdin (sin salto de linea).
console.log('1/2 Guardando ADMIN_PEPPER en el Worker...')
run(['exec', 'wrangler', 'secret', 'put', 'ADMIN_PEPPER', '--env', envName], pepper)

// 2) Actualizar el hash en D1 (via archivo: evita que la shell altere los '$').
console.log('2/2 Actualizando el hash en D1...')
const safeUsername = username.replace(/'/g, "''")
const sqlPath = join(tmpdir(), `bap-admin-reset-${Date.now()}.sql`)
writeFileSync(
  sqlPath,
  `UPDATE admins SET password_hash = '${storedHash}' WHERE username = '${safeUsername}' COLLATE NOCASE;\n` +
    `DELETE FROM admin_sessions WHERE admin_id IN (SELECT id FROM admins WHERE username = '${safeUsername}' COLLATE NOCASE);\n`,
  'utf8'
)
try {
  // Con shell (Windows) la ruta debe ir entre comillas: el directorio temporal puede tener espacios.
  const fileArg = process.platform === 'win32' ? `"${sqlPath}"` : sqlPath
  const output = run(['exec', 'wrangler', 'd1', 'execute', DATABASES[envName], '--env', envName, '--remote', '--file', fileArg])
  if (!/"changes":\s*[1-9]/.test(output) && !/changes[^0-9]*[1-9]/i.test(output)) {
    console.warn(`Aviso: no se confirmo ninguna fila actualizada. Revisa que exista el usuario "${username}".`)
  }
} finally {
  rmSync(sqlPath, { force: true })
}

console.log('')
console.log(`Listo. Inicia sesion como "${username}" con la contrasena nueva.`)
console.log('No necesitas guardar el pepper: para otro restablecimiento, vuelve a ejecutar este script.')

function run(commandArgs, input) {
  const result = spawnSync(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', commandArgs, {
    input,
    encoding: 'utf8',
    // Los .cmd de Windows requieren shell; los argumentos son fijos (sin datos del usuario).
    shell: process.platform === 'win32',
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  if (result.status !== 0) {
    console.error(result.stdout)
    console.error(result.stderr)
    fail(`Fallo: wrangler ${commandArgs.slice(2, 4).join(' ')}`)
  }
  return `${result.stdout}\n${result.stderr}`
}

function fail(message) {
  console.error(message)
  process.exit(1)
}
