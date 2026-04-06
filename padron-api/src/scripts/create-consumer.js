/**
 * CLI para registrar un nuevo consumer (app que consumira el padron-api).
 *
 * Uso:
 *   node src/scripts/create-consumer.js --name "algo-diferente-backend" \
 *        --email "ops@example.com" --rate 300
 *
 * Output:
 *   API_KEY=<key>
 *   API_SECRET=<secret>
 *   CONSUMER_ID=<uuid>
 *
 * IMPORTANTE: el secret se imprime UNA SOLA VEZ. El server NO lo almacena en claro;
 * lo deriva en cada request a partir de PADRON_MASTER_SECRET + consumer.id.
 */
require('dotenv').config();

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { ApiConsumer, sequelize } = require('../models');
const { deriveConsumerSecret } = require('../utils/secretDerive');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.name) {
    console.error('Falta --name');
    process.exit(1);
  }

  await sequelize.authenticate();

  // Generar api_key (32 bytes hex)
  const apiKey = `pk_${crypto.randomBytes(24).toString('hex')}`;
  const apiKeyPrefix = apiKey.slice(0, 16);
  const apiKeyHash = await bcrypt.hash(apiKey, 10);

  // Crear consumer primero para obtener el id
  const consumer = await ApiConsumer.create({
    name: args.name,
    api_key_prefix: apiKeyPrefix,
    api_key_hash: apiKeyHash,
    api_secret_hash: 'placeholder', // se sobreescribe abajo
    rate_limit_per_min: parseInt(args.rate, 10) || 120,
    contact_email: args.email || null,
    notes: args.notes || null,
    is_active: true,
  });

  // Derivar secret a partir del UUID generado
  const apiSecret = deriveConsumerSecret(consumer.id);
  const apiSecretHash = await bcrypt.hash(apiSecret, 10);

  await consumer.update({ api_secret_hash: apiSecretHash });

  console.log('--------------------------------------------------');
  console.log('Consumer creado. Guarda estas credenciales en lugar seguro.');
  console.log('--------------------------------------------------');
  console.log(`CONSUMER_ID=${consumer.id}`);
  console.log(`API_KEY=${apiKey}`);
  console.log(`API_SECRET=${apiSecret}`);
  console.log('--------------------------------------------------');
  console.log('Estas credenciales NO se pueden recuperar. Si se pierden, hay que regenerar.');
  console.log('--------------------------------------------------');

  await sequelize.close();
}

main().catch((err) => {
  console.error('Error creando consumer:', err);
  process.exit(1);
});
