import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PBKDF2_ITERATIONS = 100_000
const SALT_LENGTH = 32
const MIN_PASSWORD_LENGTH = 12

// La contrasena puede venir por variable de entorno para no dejarla en el historial
// de la terminal: $env:ADMIN_NEW_PASSWORD = Read-Host "Nueva contrasena"
const password = process.env.ADMIN_NEW_PASSWORD || process.argv[2]
const username = (process.env.ADMIN_USERNAME || process.argv[3] || 'admin').trim()
// El Worker recorta el pepper (ADMIN_PEPPER.trim()); aqui se hace igual para que el hash coincida.
const pepper = process.env.ADMIN_PEPPER?.trim()

if (!password) {
  console.error('Uso (PowerShell, recomendado):')
  console.error('  $env:ADMIN_PEPPER = "<pepper de produccion>"')
  console.error('  $env:ADMIN_NEW_PASSWORD = Read-Host "Nueva contrasena"')
  console.error('  pnpm --filter worker hash-password')
  process.exit(1)
}

if (!pepper) {
  console.error('Falta ADMIN_PEPPER en el entorno (debe ser el mismo valor guardado en el Worker).')
  process.exit(1)
}

if (password.length < MIN_PASSWORD_LENGTH) {
  console.error(`La contrasena debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`)
  process.exit(1)
}

if (password.toLowerCase().includes(username.toLowerCase())) {
  console.error('La contrasena no puede contener el nombre de usuario.')
  process.exit(1)
}

const salt = randomBytes(SALT_LENGTH)
const combined = `${pepper}:${password}`
const hash = pbkdf2Sync(combined, salt, PBKDF2_ITERATIONS, 32, 'sha256')

const storedHash = `pbkdf2$${salt.toString('hex')}$${hash.toString('hex')}`
const safeUsername = username.replace(/'/g, "''")
const sql = `UPDATE admins SET password_hash = '${storedHash}' WHERE username = '${safeUsername}' COLLATE NOCASE;\n`

// El SQL va a un archivo: pasarlo por linea de comandos rompe el hash en PowerShell,
// que interpreta los '$' del hash como variables.
const sqlPath = join(tmpdir(), `bap-admin-password-${Date.now()}.sql`)
writeFileSync(sqlPath, sql, 'utf8')

console.log('')
console.log(`Hash generado para "${username}" (guardado en ${sqlPath}).`)
console.log('')
console.log('Aplicar en produccion:')
console.log(`pnpm --filter worker exec wrangler d1 execute bap-shop-db --env production --remote --file "${sqlPath}"`)
console.log('')
console.log('Despues borra el archivo:')
console.log(`Remove-Item "${sqlPath}"`)
