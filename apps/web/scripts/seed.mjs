import bcrypt from "bcryptjs";
import pg from "pg";
import { createPgSocket, getDirectDatabaseUrl } from "./env.mjs";

const { Client } = pg;

function normalizePartNumber(raw) {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

async function main() {
  const connectionString = getDirectDatabaseUrl();
  const client = new Client({ connectionString, stream: createPgSocket });
  await client.connect();

  try {
    const defaultPassHash = await bcrypt.hash("SparePulseDemo123!", 10);
    await client.query("BEGIN");

    await client.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, 'admin')
       ON CONFLICT (email) DO NOTHING`,
      ["admin@sparepulse.io", defaultPassHash],
    );

    const factories = [
      {
        email: "procurement@bharatforge-chakan.example.com",
        organizationName: "Bharat Precision Forgings — Chakan Plant",
        address: "Plot B-14, MIDC Chakan Phase II, Pune, Maharashtra 410501",
        lat: 18.7606,
        lng: 73.8636,
        phone: "+919822011101",
        downtimePerHour: 45000,
      },
      {
        email: "maintenance@deccanauto-pimpri.example.com",
        organizationName: "Deccan Automotive Components — Pimpri",
        address:
          "Sector 7, Bhosari Industrial Area, Pimpri-Chinchwad, Pune 411026",
        lat: 18.6298,
        lng: 73.7997,
        phone: "+919822011102",
        downtimePerHour: 32000,
      },
    ];

    for (const f of factories) {
      const userRes = await client.query(
        `INSERT INTO users (email, password_hash, role)
         VALUES ($1, $2, 'factory')
         ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
         RETURNING id`,
        [f.email, defaultPassHash],
      );
      const userId = userRes.rows[0].id;

      await client.query(
        `INSERT INTO factories (user_id, organization_name, address, latitude, longitude, phone, downtime_cost_per_hour)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (user_id) DO UPDATE SET
           organization_name = EXCLUDED.organization_name,
           address = EXCLUDED.address,
           latitude = EXCLUDED.latitude,
           longitude = EXCLUDED.longitude,
           phone = EXCLUDED.phone,
           downtime_cost_per_hour = EXCLUDED.downtime_cost_per_hour`,
        [
          userId,
          f.organizationName,
          f.address,
          f.lat,
          f.lng,
          f.phone,
          f.downtimePerHour,
        ],
      );
    }

    const suppliers = [
      {
        email: "sales@sahyadribearings.example.com",
        businessName: "Sahyadri Industrial Bearings & Seals",
        address: "Shop 12, MIDC Bhosari, Pimpri-Chinchwad, Pune 411026",
        lat: 18.6372,
        lng: 73.8414,
        phone: "+919823022201",
        verificationStatus: "verified",
        reliabilityScore: 4.85,
      },
      {
        email: "dispatch@chakanhydraulics.example.com",
        businessName: "Chakan Hydraulics & Pneumatics Supply",
        address: "Gate 4, Talegaon-Chakan Road, Pune 410501",
        lat: 18.7441,
        lng: 73.8358,
        phone: "+919823022202",
        verificationStatus: "verified",
        reliabilityScore: 4.7,
      },
      {
        email: "orders@puneautomation.example.com",
        businessName: "Pune Automation & Switchgear Mart",
        address: "42 Nana Peth Spare Market, Pune 411002",
        lat: 18.5167,
        lng: 73.8686,
        phone: "+919823022203",
        verificationStatus: "verified",
        reliabilityScore: 4.6,
      },
      {
        email: "desk@maharashtratransmission.example.com",
        businessName: "Maharashtra Power Transmission Co.",
        address: "Plot E-9, MIDC Ranjangaon, Pune 412220",
        lat: 18.758,
        lng: 74.242,
        phone: "+919823022204",
        verificationStatus: "verified",
        reliabilityScore: 4.45,
      },
      {
        email: "supply@walujspares.example.com",
        businessName: "Waluj Heavy Spares & Valves",
        address: "K-22, MIDC Waluj, Chhatrapati Sambhajinagar 431136",
        lat: 19.8396,
        lng: 75.2392,
        phone: "+919823022205",
        verificationStatus: "verified",
        reliabilityScore: 4.3,
      },
    ];

    const supplierIds = new Map();
    for (const s of suppliers) {
      const userRes = await client.query(
        `INSERT INTO users (email, password_hash, role)
         VALUES ($1, $2, 'supplier')
         ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
         RETURNING id`,
        [s.email, defaultPassHash],
      );
      const userId = userRes.rows[0].id;

      const supRes = await client.query(
        `INSERT INTO suppliers (user_id, business_name, address, latitude, longitude, phone, verification_status, reliability_score)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (user_id) DO UPDATE SET
           business_name = EXCLUDED.business_name,
           address = EXCLUDED.address,
           latitude = EXCLUDED.latitude,
           longitude = EXCLUDED.longitude,
           phone = EXCLUDED.phone,
           verification_status = EXCLUDED.verification_status,
           reliability_score = EXCLUDED.reliability_score
         RETURNING id`,
        [
          userId,
          s.businessName,
          s.address,
          s.lat,
          s.lng,
          s.phone,
          s.verificationStatus,
          s.reliabilityScore,
        ],
      );
      supplierIds.set(s.email, supRes.rows[0].id);
    }

    const catalog = [
      {
        partNumber: "SKF-6205-2RS1",
        name: "Deep Groove Ball Bearing 6205-2RS1",
        description:
          "25x52x15mm double rubber sealed deep groove ball bearing for electric motors and conveyors.",
        manufacturer: "SKF",
        category: "Bearings",
      },
      {
        partNumber: "FAG-6205-2RSR",
        name: "Deep Groove Ball Bearing 6205-2RSR",
        description:
          "25x52x15mm sealed radial ball bearing (FAG equivalent to SKF 6205-2RS1).",
        manufacturer: "Schaeffler FAG",
        category: "Bearings",
      },
      {
        partNumber: "NTN-6205LLU",
        name: "Sealed Ball Bearing 6205LLU",
        description:
          "25x52x15mm contact-sealed ball bearing for high-speed spindles.",
        manufacturer: "NTN",
        category: "Bearings",
      },
      {
        partNumber: "SIEMENS-3RT2026-1AP00",
        name: "Power Contactor 25A 230VAC Coil",
        description:
          "SIRIUS 3-pole AC-3 25A 11kW/400V industrial contactor with 230VAC coil.",
        manufacturer: "Siemens",
        category: "Switchgear",
      },
      {
        partNumber: "SCHNEIDER-LC1D25P7",
        name: "TeSys D Contactor 3P 25A 230VAC",
        description: "3-pole 25A AC-3 contactor with 230V 50/60Hz coil.",
        manufacturer: "Schneider Electric",
        category: "Switchgear",
      },
      {
        partNumber: "REXROTH-4WE6D62/EG24N9K4",
        name: "Hydraulic Directional Solenoid Valve 4WE6",
        description:
          "NG6 Cetop 3 direct-operated 4/2 directional spool valve, 24VDC solenoid.",
        manufacturer: "Bosch Rexroth",
        category: "Hydraulics",
      },
      {
        partNumber: "FESTO-DSBC-50-100-PPVA-N3",
        name: "Pneumatic Profile Cylinder 50mm Bore 100mm Stroke",
        description:
          "ISO 15552 double-acting pneumatic cylinder with self-adjusting cushioning.",
        manufacturer: "Festo",
        category: "Pneumatics",
      },
      {
        partNumber: "GATES-B68-HIBOWER",
        name: "Industrial V-Belt B68 Hi-Power II",
        description:
          "Classical wrapped V-belt 17x1770mm for press and compressor drives.",
        manufacturer: "Gates",
        category: "Power Transmission",
      },
    ];

    const partIds = new Map();
    for (const p of catalog) {
      const norm = normalizePartNumber(p.partNumber);
      const res = await client.query(
        `INSERT INTO parts (part_number, normalized_part_number, name, description, manufacturer, category)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (part_number) DO UPDATE SET
           normalized_part_number = EXCLUDED.normalized_part_number,
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           manufacturer = EXCLUDED.manufacturer,
           category = EXCLUDED.category
         RETURNING id`,
        [p.partNumber, norm, p.name, p.description, p.manufacturer, p.category],
      );
      partIds.set(p.partNumber, res.rows[0].id);
    }

    const equivalents = [
      ["SKF-6205-2RS1", "FAG-6205-2RSR", "Schaeffler FAG"],
      ["FAG-6205-2RSR", "SKF-6205-2RS1", "SKF"],
      ["SKF-6205-2RS1", "NTN-6205LLU", "NTN"],
      ["NTN-6205LLU", "SKF-6205-2RS1", "SKF"],
      ["SIEMENS-3RT2026-1AP00", "SCHNEIDER-LC1D25P7", "Schneider Electric"],
      ["SCHNEIDER-LC1D25P7", "SIEMENS-3RT2026-1AP00", "Siemens"],
    ];

    for (const [orig, equiv, manufacturer] of equivalents) {
      const origId = partIds.get(orig);
      const equivId = partIds.get(equiv);
      if (!origId || !equivId) continue;
      await client.query(
        `INSERT INTO part_equivalents (original_part_id, equivalent_part_id, manufacturer, verification_status)
         VALUES ($1, $2, $3, 'verified')
         ON CONFLICT (original_part_id, equivalent_part_id) DO UPDATE SET
           verification_status = 'verified'`,
        [origId, equivId, manufacturer],
      );
    }

    const inventories = [
      ["sales@sahyadribearings.example.com", "SKF-6205-2RS1", 48, 420.0, "INR"],
      ["sales@sahyadribearings.example.com", "FAG-6205-2RSR", 30, 395.0, "INR"],
      ["sales@sahyadribearings.example.com", "NTN-6205LLU", 15, 410.0, "INR"],
      [
        "dispatch@chakanhydraulics.example.com",
        "SKF-6205-2RS1",
        12,
        445.0,
        "INR",
      ],
      [
        "dispatch@chakanhydraulics.example.com",
        "REXROTH-4WE6D62/EG24N9K4",
        6,
        8450.0,
        "INR",
      ],
      [
        "dispatch@chakanhydraulics.example.com",
        "FESTO-DSBC-50-100-PPVA-N3",
        9,
        6200.0,
        "INR",
      ],
      [
        "orders@puneautomation.example.com",
        "SIEMENS-3RT2026-1AP00",
        22,
        2350.0,
        "INR",
      ],
      [
        "orders@puneautomation.example.com",
        "SCHNEIDER-LC1D25P7",
        18,
        2240.0,
        "INR",
      ],
      [
        "desk@maharashtratransmission.example.com",
        "FAG-6205-2RSR",
        60,
        385.0,
        "INR",
      ],
      [
        "desk@maharashtratransmission.example.com",
        "GATES-B68-HIBOWER",
        35,
        980.0,
        "INR",
      ],
      ["supply@walujspares.example.com", "SKF-6205-2RS1", 100, 390.0, "INR"],
      [
        "supply@walujspares.example.com",
        "REXROTH-4WE6D62/EG24N9K4",
        4,
        8100.0,
        "INR",
      ],
    ];

    for (const [email, partNumber, qty, unitPrice, currency] of inventories) {
      const sId = supplierIds.get(email);
      const pId = partIds.get(partNumber);
      await client.query(
        `INSERT INTO supplier_inventory (supplier_id, part_id, quantity_available, unit_price, currency)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (supplier_id, part_id) DO UPDATE SET
           quantity_available = EXCLUDED.quantity_available,
           unit_price = EXCLUDED.unit_price,
           currency = EXCLUDED.currency,
           updated_at = NOW()`,
        [sId, pId, qty, unitPrice, currency],
      );
    }

    await client.query("COMMIT");
    console.log("Seed data applied successfully.");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
