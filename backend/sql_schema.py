"""
backend/sql_schema.py — Unified OmniStore & PrimeLogistics Database Schema and Seed Data
"""

SCHEMA_SQL = """
DROP TABLE IF EXISTS security_audit_logs;
DROP TABLE IF EXISTS product_specs;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS deliveries;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS employees;
DROP TABLE IF EXISTS departments;

CREATE TABLE customers (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    country TEXT NOT NULL,
    signup_date DATE NOT NULL,
    is_prime INTEGER NOT NULL -- 1 for True, 0 for False
);

CREATE TABLE products (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL,
    stock_quantity INTEGER NOT NULL,
    rating REAL NOT NULL
);

CREATE TABLE orders (
    id INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    order_date DATE NOT NULL,
    total_amount REAL NOT NULL,
    status TEXT NOT NULL, -- 'completed', 'shipped', 'cancelled', 'returned'
    FOREIGN KEY (customer_id) REFERENCES customers(id)
);

CREATE TABLE order_items (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE deliveries (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL,
    driver_id INTEGER NOT NULL,
    dispatch_time DATETIME NOT NULL,
    delivery_time DATETIME, -- NULL if pending
    status TEXT NOT NULL, -- 'delivered', 'in_transit', 'delayed'
    FOREIGN KEY (order_id) REFERENCES orders(id)
);

CREATE TABLE departments (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    location TEXT NOT NULL
);

CREATE TABLE employees (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    department_id INTEGER NOT NULL,
    salary REAL NOT NULL,
    manager_id INTEGER, -- NULL for top executives
    hire_date DATE NOT NULL,
    FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE product_specs (
    product_id INTEGER PRIMARY KEY,
    sku TEXT NOT NULL,
    weight_kg REAL NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    tags_json TEXT NOT NULL,
    attributes_json TEXT NOT NULL,
    raw_price_text TEXT,
    bonus_discount REAL,
    FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE security_audit_logs (
    id INTEGER PRIMARY KEY,
    employee_id INTEGER NOT NULL,
    raw_token TEXT NOT NULL,
    encoded_payload TEXT NOT NULL,
    event_timestamp DATETIME NOT NULL,
    FOREIGN KEY (employee_id) REFERENCES employees(id)
);
"""

SEED_DATA_SQL = """
-- Customers
INSERT INTO customers (id, name, email, country, signup_date, is_prime) VALUES
(1, 'Alice Walker', 'alice.walker@gmail.com', 'USA', '2024-01-15', 1),
(2, 'Bob Chen', 'bob.chen@corp.amazon.com', 'USA', '2024-02-10', 1),
(3, 'Chloe Dubois', 'chloe.d@yahoo.fr', 'France', '2023-11-05', 0),
(4, 'David Patel', 'david.patel@stanford.edu', 'USA', '2024-03-22', 1),
(5, 'Elena Rossi', 'elena.rossi@outlook.com', 'Italy', '2024-01-02', 0),
(6, 'Fiona Macleod', 'fiona.m@ed.ac.uk', 'UK', '2024-02-18', 1),
(7, 'George Harris', 'george.h@gmail.com', 'Canada', '2023-08-14', 0),
(8, 'Hannah Schmidt', 'hannah.s@tech.de', 'Germany', '2024-04-01', 1),
(9, 'Ian O''Connor', 'ian.oc@dublin.ie', 'Ireland', '2024-01-28', 0),
(10, 'Julia Santos', 'julia.santos@gmail.com', 'Brazil', '2023-12-19', 1);

-- Products
INSERT INTO products (id, title, category, price, stock_quantity, rating) VALUES
(101, 'Echo Dot 5th Gen', 'Electronics', 49.99, 150, 4.7),
(102, 'Kindle Paperwhite', 'Electronics', 139.99, 45, 4.8),
(103, 'Fire TV Stick 4K', 'Electronics', 39.99, 0, 4.6),
(104, 'Noise Cancelling Headphones', 'Audio', 299.99, 20, 4.9),
(105, 'Ergonomic Mechanical Keyboard', 'Computers', 119.99, 0, 4.4),
(106, 'Wireless Gaming Mouse', 'Computers', 59.99, 85, 4.3),
(107, 'Smart LED Light Bulb', 'Home', 14.99, 240, 4.2),
(108, 'Instant Air Fryer Pro', 'Home', 89.99, 30, 4.6),
(109, 'Organic Green Tea (100 bags)', 'Grocery', 18.50, 310, 4.5),
(110, 'Stainless Steel Water Bottle', 'Fitness', 24.99, 120, 4.7);

-- Orders
INSERT INTO orders (id, customer_id, order_date, total_amount, status) VALUES
(1001, 1, '2024-02-01', 189.98, 'completed'),
(1002, 2, '2024-02-15', 599.98, 'completed'),
(1003, 1, '2024-02-18', 49.99, 'completed'),
(1004, 4, '2024-03-25', 139.99, 'completed'),
(1005, 6, '2024-03-01', 339.98, 'completed'),
(1006, 8, '2024-04-05', 89.99, 'completed'),
(1007, 2, '2024-04-10', 49.99, 'cancelled'),
(1008, 10, '2024-04-12', 299.99, 'shipped'),
(1009, 1, '2024-04-15', 524.97, 'completed'),
(1010, 5, '2024-01-20', 14.99, 'returned');

-- Order Items
INSERT INTO order_items (id, order_id, product_id, quantity, unit_price) VALUES
(1, 1001, 101, 1, 49.99),
(2, 1001, 102, 1, 139.99),
(3, 1002, 104, 2, 299.99),
(4, 1003, 101, 1, 49.99),
(5, 1004, 102, 1, 139.99),
(6, 1005, 104, 1, 299.99),
(7, 1005, 103, 1, 39.99),
(8, 1006, 108, 1, 89.99),
(9, 1008, 104, 1, 299.99),
(10, 1009, 104, 1, 299.99),
(11, 1009, 105, 1, 119.99),
(12, 1009, 106, 1, 59.99),
(13, 1009, 108, 1, 89.99);

-- Deliveries
INSERT INTO deliveries (id, order_id, driver_id, dispatch_time, delivery_time, status) VALUES
(501, 1001, 201, '2024-02-01 10:00:00', '2024-02-01 15:30:00', 'delivered'),
(502, 1002, 202, '2024-02-15 08:30:00', '2024-02-16 11:45:00', 'delivered'),
(503, 1003, 201, '2024-02-18 14:00:00', '2024-02-18 17:10:00', 'delivered'),
(504, 1004, 203, '2024-03-25 09:15:00', '2024-03-26 14:20:00', 'delivered'),
(505, 1005, 204, '2024-03-01 11:00:00', '2024-03-03 16:00:00', 'delivered'),
(506, 1006, 202, '2024-04-05 07:45:00', '2024-04-05 13:00:00', 'delivered'),
(507, 1008, 205, '2024-04-12 10:30:00', NULL, 'in_transit'),
(508, 1009, 201, '2024-04-15 12:00:00', '2024-04-16 09:30:00', 'delivered');

-- Departments
INSERT INTO departments (id, name, location) VALUES
(1, 'Cloud & Infrastructure', 'Seattle, WA'),
(2, 'E-Commerce Operations', 'Austin, TX'),
(3, 'Fulfillment Logistics', 'Nashville, TN'),
(4, 'AI & Personalization', 'Sunnyvale, CA');

-- Employees
INSERT INTO employees (id, name, department_id, salary, manager_id, hire_date) VALUES
(1, 'Sarah Jenkins', 1, 240000.0, NULL, '2020-03-15'),
(2, 'Marcus Thorne', 1, 165000.0, 1, '2021-06-01'),
(3, 'Amina Yusuf', 1, 175000.0, 1, '2022-01-10'),
(4, 'Carlos Ramirez', 2, 195000.0, NULL, '2019-11-20'),
(5, 'Deepak Verma', 2, 210000.0, 4, '2020-08-15'), -- Earns more than manager (Carlos)!
(6, 'Emily Watson', 2, 130000.0, 4, '2023-04-12'),
(7, 'Frank Zhao', 3, 140000.0, NULL, '2021-09-01'),
(8, 'Grace Kelly', 3, 145000.0, 7, '2022-05-18'), -- Earns more than manager (Frank)!
(9, 'Hassan Al-Mansoor', 4, 260000.0, NULL, '2018-05-10'),
(10, 'Ivy Taylor', 4, 220000.0, 9, '2021-11-01');

-- Product Specs (Text, Math/Trig, JSON, Arrays, Type Conversions & NULL handling)
INSERT INTO product_specs (product_id, sku, weight_kg, latitude, longitude, tags_json, attributes_json, raw_price_text, bonus_discount) VALUES
(101, '  elec-101-us  ', 0.34, 47.6062, -122.3321, '["smart-home","voice","bestseller"]', '{"brand":"OmniEcho","warranty_months":12,"specs":{"color":"charcoal","watts":15}}', '$49.99', 5.0),
(102, '  ELEC-102-uk ', 0.21, 51.5074, -0.1278, '["reading","e-ink","waterproof"]', '{"brand":"OmniRead","warranty_months":24,"specs":{"color":"black","storage_gb":16}}', '$139.99', 0.0),
(103, 'elec-103-ca', 0.14, 43.6532, -79.3832, '["streaming","4k","hdr"]', '{"brand":"OmniStream","warranty_months":12,"specs":{"color":"black","hdmi":"2.1"}}', '39.99', NULL),
(104, '  audo-104-pro  ', 0.28, 37.3382, -121.8863, '["audio","anc","wireless"]', '{"brand":"OmniSound","warranty_months":24,"specs":{"color":"silver","battery_hr":30}}', '$299.99', 25.0),
(105, 'comp-105-mech', 1.15, 30.2672, -97.7431, '["keyboard","mechanical","rgb"]', '{"brand":"KeyForge","warranty_months":36,"specs":{"switches":"tactile","wireless":true}}', '119.99', 0.0),
(106, '  COMP-106-wl  ', 0.09, 36.1627, -86.7816, '["mouse","gaming","wireless"]', '{"brand":"KeyForge","warranty_months":24,"specs":{"dpi":16000,"wireless":true}}', 'INVALID', NULL),
(107, 'home-107-led', 0.12, 48.8566, 2.3522, '["lighting","smart-home","led"]', '{"brand":"Lumina","warranty_months":18,"specs":{"lumens":800,"rgb":true}}', '$14.99', 2.5),
(108, '  HOME-108-fry ', 4.65, 52.5200, 13.4050, '["kitchen","appliances","pro"]', '{"brand":"ChefPro","warranty_months":24,"specs":{"capacity_qt":6,"watts":1700}}', '89.99', 10.0),
(109, 'groc-109-tea', 0.25, 35.6762, 139.6503, '["organic","beverage","tea"]', '{"brand":"ZenLeaf","warranty_months":6,"specs":{"bags":100,"caffeine":"low"}}', NULL, NULL),
(110, '  FIT-110-h2o ', 0.42, -23.5505, -46.6333, '["fitness","hydration","steel"]', '{"brand":"HydroPeak","warranty_months":60,"specs":{"oz":32,"insulated":true}}', '$24.99', 0.0);

-- Security Audit Logs (Dates/Timestamps, Base64/Hex, Hashing & Session Metadata)
INSERT INTO security_audit_logs (id, employee_id, raw_token, encoded_payload, event_timestamp) VALUES
(1, 1, 'sess_sarah_001', 'cm9sZT1hZG1pbiZ0aWVyPXByb2Q=', '2024-04-15 09:42:18'),
(2, 2, 'sess_marcus_002', 'cm9sZT1lbmdpbmVlciZ0aWVyPXN0YWdpbmc=', '2024-04-15 11:05:44'),
(3, 4, 'sess_carlos_004', 'cm9sZT1vcHMmdGllcj1wcm9k', '2024-04-16 14:22:09'),
(4, 5, 'sess_deepak_005', 'cm9sZT1kZXYmdGllcj1wcm9k', '2024-04-17 16:55:31'),
(5, 9, 'sess_hassan_009', 'cm9sZT1kaXJlY3RvciZ0aWVyPXByb2Q=', '2024-04-18 08:15:00');
"""
