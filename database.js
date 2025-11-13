const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_FILE =
  process.env.DATABASE_FILE ||
  (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith("file:")
    ? process.env.DATABASE_URL.replace("file:", "")
    : path.join(DATA_DIR, "malabar-grove.db"));

const db = new Database(DB_FILE);

db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

const createTables = `
  CREATE TABLE IF NOT EXISTS menu_items (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT DEFAULT "",
    price REAL NOT NULL,
    taxRate REAL DEFAULT 5,
    image TEXT DEFAULT ""
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    customerName TEXT,
    suiteNumber TEXT,
    tableNumber TEXT,
    checkInDate TEXT,
    checkOutDate TEXT,
    notes TEXT,
    lineItems TEXT NOT NULL,
    totals TEXT NOT NULL,
    paymentStatus TEXT DEFAULT 'pending',
    paymentMethod TEXT DEFAULT '',
    paidAt TEXT,
    updatedAt TEXT NOT NULL
  );
`;

db.exec(createTables);

const defaultMenu = [
  {
    id: "puttu-kadala",
    name: "Puttu with Kadala Curry",
    description: "Steamed rice flour cylinders layered with coconut, served with a hearty black chickpea curry.",
    price: 80,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1601052412324-3df14a9aed33?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "appam-veg-stew",
    name: "Appam with Veg Stew",
    description: "Soft lace-edged appams paired with mildly spiced coconut milk stew and garden vegetables.",
    price: 90,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1612874472015-5e84f927afc6?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "idiyappam-egg-curry",
    name: "Idiyappam with Egg Curry",
    description: "String hoppers absorbing a rich Kerala-style egg curry simmered with coconut and shallots.",
    price: 100,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1604908177196-8c852e6a3d1d?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "parotta-beef-curry",
    name: "Kerala Parotta with Beef Curry",
    description: "Layered, flaky parottas served with slow-cooked beef in roasted coconut masala.",
    price: 150,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1626082927389-6cd37c01bca8?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "sadya",
    name: "Sadya (Full Meal)",
    description: "Traditional banana leaf feast featuring rice, curries, pickles, and payasam.",
    price: 200,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1612874472015-5e84f927afc6?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "karimeen-pollichathu",
    name: "Karimeen Pollichathu",
    description: "Pearl spot fish marinated with spices, steamed in banana leaves for a smoky aroma.",
    price: 250,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "meen-curry",
    name: "Meen Curry",
    description: "Tangy fish curry simmered with kokum, curry leaves, and coconut paste.",
    price: 150,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1576402187878-974f70c890a5?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "chemmeen-curry",
    name: "Chemmeen Curry",
    description: "Juicy prawns cooked in coconut milk with ginger, garlic, and chillies.",
    price: 220,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1525755662778-989d0524087e?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "kozhi-varutharachathu",
    name: "Kozhi Varutharachathu",
    description: "Roasted chicken in a spicy, dark coconut gravy laced with crushed pepper.",
    price: 180,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1543353071-873f17a7a088?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "erachi-varattiyathu",
    name: "Erachi Varattiyathu",
    description: "Dry-fried beef tossed with shallots, coconut slivers, and garam masala.",
    price: 200,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "duck-roast",
    name: "Duck Roast",
    description: "Fragrant duck cooked with caramelised onions, spices, and coconut milk.",
    price: 250,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1499028344343-cd173ffc68a9?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "kappa-meen",
    name: "Kappa with Meen Curry",
    description: "Boiled tapioca mash paired with fiery Kerala fish curry.",
    price: 130,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1505935428862-770b6f24f629?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "malabar-chicken-biryani",
    name: "Malabar Chicken Biryani",
    description: "Short-grain jeerakasala rice layered with spiced chicken and fried shallots.",
    price: 180,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1604908177076-84b0d1d3e89e?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "pazham-pori",
    name: "Pazham Pori",
    description: "Crispy ripe banana fritters with a hint of turmeric and sugar.",
    price: 50,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "ada-pradhaman",
    name: "Ada Pradhaman",
    description: "Rice ada payasam steeped in jaggery, coconut milk, and cardamom.",
    price: 90,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "palada-payasam",
    name: "Palada Payasam",
    description: "Creamy milk-based dessert with roasted rice flakes and ghee-toasted nuts.",
    price: 100,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1544794573-ff20d3aaa576?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "neychoru",
    name: "Neychoru (Ghee Rice)",
    description: "Aromatic short-grain rice cooked with ghee, cashews, and raisins.",
    price: 120,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1447078806655-40579c2520d6?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "chatti-pathiri",
    name: "Chatti Pathiri",
    description: "Layered Malabar pastry with spiced meat filling and beaten egg wash.",
    price: 100,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1588166526667-1ba55228f29d?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "unniyappam",
    name: "Unniyappam",
    description: "Sweet rice fritters with jaggery, banana, and toasted coconut bits.",
    price: 40,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1576402187878-974f70c890a5?auto=format&fit=crop&w=900&q=80",
  },
  {
    id: "parippu-vada-tea",
    name: "Parippu Vada with Tea",
    description: "Crisp lentil fritters served with hot cardamom tea.",
    price: 30,
    taxRate: 0,
    image: "https://images.unsplash.com/photo-1604908177196-8c852e6a3d1d?auto=format&fit=crop&w=900&q=80",
  },
];

const menuCount = db.prepare("SELECT COUNT(*) as count FROM menu_items").get().count;
if (menuCount === 0) {
  const insert = db.prepare(
    "INSERT INTO menu_items (id, name, description, price, taxRate, image) VALUES (@id, @name, @description, @price, @taxRate, @image)"
  );
  const transaction = db.transaction((items) => {
    items.forEach((item) => insert.run(item));
  });
  transaction(defaultMenu);
  console.log("Seeded menu_items table with Kerala dishes.");
}

module.exports = {
  db,
};

