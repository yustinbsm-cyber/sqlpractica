// Bases de datos de demostración 100% originales para probar SQLPractica al instante

export const DEMO_DATABASES = {
  tienda: {
    id: 'tienda',
    name: 'Tienda Online (Demo)',
    nameEn: 'Online Store (Demo)',
    description: 'E-commerce con categorías, productos, clientes, pedidos y detalles. Incluye relaciones FK, precios, fechas y valores NULL.',
    descriptionEn: 'E-commerce database with categories, products, customers, orders, and order items. Includes FK relationships, prices, dates, and NULL values.',
    icon: 'shopping-bag',
    sql: `
CREATE TABLE categorias (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  descripcion TEXT
);

CREATE TABLE productos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  categoria_id INTEGER REFERENCES categorias(id),
  precio REAL NOT NULL,
  costo REAL NOT NULL,
  stock INTEGER NOT NULL,
  marca TEXT
);

CREATE TABLE clientes (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  ciudad TEXT NOT NULL,
  pais TEXT NOT NULL,
  email TEXT NOT NULL,
  telefono TEXT,
  fecha_registro TEXT NOT NULL
);

CREATE TABLE pedidos (
  id INTEGER PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  fecha_pedido TEXT NOT NULL,
  fecha_envio TEXT,
  estado TEXT NOT NULL,
  total REAL NOT NULL
);

CREATE TABLE detalle_pedidos (
  id INTEGER PRIMARY KEY,
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id),
  producto_id INTEGER NOT NULL REFERENCES productos(id),
  cantidad INTEGER NOT NULL,
  precio_unitario REAL NOT NULL
);

INSERT INTO categorias VALUES
  (1, 'Laptops', 'Equipos portátiles de trabajo y estudio'),
  (2, 'Periféricos', 'Teclados, ratones y accesorios de escritorio'),
  (3, 'Audio', 'Auriculares, micrófonos y altavoces'),
  (4, 'Monitores', 'Pantallas profesionales y de alta frecuencia'),
  (5, 'Almacenamiento', 'Discos SSD y unidades externas'),
  (6, 'Redes', 'Routers y adaptadores sin productos aún');

INSERT INTO productos VALUES
  (1, 'Ultrabook Nova 14', 1, 1150.00, 780.00, 14, 'AsterTech'),
  (2, 'Portátil ProBook 16', 1, 1490.00, 990.00, 8, 'AsterTech'),
  (3, 'Laptop LiteAir 13', 1, 820.00, 540.00, 22, 'NordicSys'),
  (4, 'Teclado Mecánico Tactil', 2, 115.00, 52.00, 45, 'KiboGear'),
  (5, 'Ratón Ergonómico Pulse', 2, 68.50, 29.00, 60, 'KiboGear'),
  (6, 'Hub USB-C 8 en 1', 2, 49.00, 18.00, 75, 'VeloLink'),
  (7, 'Auriculares Studio Pro', 3, 210.00, 110.00, 30, 'Sonora'),
  (8, 'Micrófono Condensador Vox', 3, 135.00, 65.00, 19, 'Sonora'),
  (9, 'Altavoz Compacto Mini', 3, 59.00, 25.00, 50, NULL),
  (10, 'Monitor 4K Crisp 27', 4, 460.00, 290.00, 12, 'Lumix'),
  (11, 'Monitor Curvo Wide 34', 4, 620.00, 400.00, 6, 'Lumix'),
  (12, 'SSD NVMe 1TB Turbo', 5, 98.00, 54.00, 40, 'DataCore'),
  (13, 'SSD Externo 2TB Shield', 5, 165.00, 95.00, 25, 'DataCore'),
  (14, 'Alfombrilla XL Escritorio', 2, 24.00, 8.00, 110, NULL);

INSERT INTO clientes VALUES
  (1, 'Lucía Fernández', 'Madrid', 'España', 'lucia.f@correo.example', '+34 600 111 222', '2024-01-15'),
  (2, 'Mateo Rojas', 'Bogotá', 'Colombia', 'mateo.r@correo.example', '+57 301 555 010', '2024-02-03'),
  (3, 'Sofía Morales', 'Ciudad de México', 'México', 'sofia.m@correo.example', NULL, '2024-02-19'),
  (4, 'Diego Herrera', 'Buenos Aires', 'Argentina', 'diego.h@correo.example', '+54 11 4321 9000', '2024-03-10'),
  (5, 'Valentina Castro', 'Lima', 'Perú', 'valen.c@correo.example', '+51 999 888 777', '2024-03-22'),
  (6, 'Andrés Vega', 'Madrid', 'España', 'andres.v@correo.example', NULL, '2024-04-05'),
  (7, 'Camila Navarro', 'Santiago', 'Chile', 'camila.n@correo.example', '+56 9 8765 4321', '2024-04-18'),
  (8, 'Javier Ortega', 'Barcelona', 'España', 'javier.o@correo.example', '+34 611 333 444', '2024-05-02'),
  (9, 'Elena Paredes', 'Medellín', 'Colombia', 'elena.p@correo.example', NULL, '2024-05-20'),
  (10, 'Tomás Silva', 'Montevideo', 'Uruguay', 'tomas.s@correo.example', '+598 99 123 456', '2024-06-11');

INSERT INTO pedidos VALUES
  (101, 1, '2024-06-01', '2024-06-03', 'entregado', 1265.00),
  (102, 2, '2024-06-04', '2024-06-07', 'entregado', 278.50),
  (103, 3, '2024-06-08', '2024-06-10', 'entregado', 460.00),
  (104, 1, '2024-06-12', '2024-06-14', 'entregado', 165.00),
  (105, 4, '2024-06-15', NULL, 'pendiente', 1490.00),
  (106, 5, '2024-06-18', '2024-06-21', 'entregado', 345.00),
  (107, 6, '2024-06-20', NULL, 'cancelado', 820.00),
  (108, 7, '2024-06-22', '2024-06-25', 'enviado', 718.00),
  (109, 2, '2024-06-24', '2024-06-26', 'entregado', 196.00),
  (110, 8, '2024-06-27', NULL, 'pendiente', 558.00);

INSERT INTO detalle_pedidos VALUES
  (1, 101, 1, 1, 1150.00),
  (2, 101, 4, 1, 115.00),
  (3, 102, 7, 1, 210.00),
  (4, 102, 5, 1, 68.50),
  (5, 103, 10, 1, 460.00),
  (6, 104, 13, 1, 165.00),
  (7, 105, 2, 1, 1490.00),
  (8, 106, 7, 1, 210.00),
  (9, 106, 8, 1, 135.00),
  (10, 107, 3, 1, 820.00),
  (11, 108, 11, 1, 620.00),
  (12, 108, 12, 1, 98.00),
  (13, 109, 12, 2, 98.00),
  (14, 110, 10, 1, 460.00),
  (15, 110, 6, 2, 49.00);
`
  },

  academia: {
    id: 'academia',
    name: 'Academia Universitaria (Demo)',
    nameEn: 'University Academy (Demo)',
    description: 'Departamentos, profesores, cursos, estudiantes e inscripciones con calificaciones, créditos y becas.',
    descriptionEn: 'Departments, professors, courses, students, and enrollments with grades, credits, and scholarships.',
    icon: 'graduation-cap',
    sql: `
CREATE TABLE departamentos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  edificio TEXT NOT NULL,
  presupuesto REAL NOT NULL
);

CREATE TABLE profesores (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  departamento_id INTEGER REFERENCES departamentos(id),
  anios_experiencia INTEGER NOT NULL,
  salario REAL NOT NULL,
  especialidad TEXT
);

CREATE TABLE cursos (
  id INTEGER PRIMARY KEY,
  codigo TEXT NOT NULL,
  titulo TEXT NOT NULL,
  departamento_id INTEGER NOT NULL REFERENCES departamentos(id),
  profesor_id INTEGER REFERENCES profesores(id),
  creditos INTEGER NOT NULL,
  cupo_maximo INTEGER NOT NULL
);

CREATE TABLE estudiantes (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  carrera TEXT NOT NULL,
  semestre INTEGER NOT NULL,
  promedio REAL NOT NULL,
  beca_porcentaje INTEGER
);

CREATE TABLE inscripciones (
  id INTEGER PRIMARY KEY,
  estudiante_id INTEGER NOT NULL REFERENCES estudiantes(id),
  curso_id INTEGER NOT NULL REFERENCES cursos(id),
  periodo TEXT NOT NULL,
  nota_final REAL
);

INSERT INTO departamentos VALUES
  (1, 'Ingeniería de Software', 'Edificio Norte', 420000),
  (2, 'Ciencia de Datos', 'Edificio Norte', 380000),
  (3, 'Matemáticas Aplicadas', 'Edificio Central', 290000),
  (4, 'Diseño Digital', 'Edificio Sur', 250000),
  (5, 'Astronomía', 'Observatorio', 310000);

INSERT INTO profesores VALUES
  (1, 'Dra. Clara Méndez', 1, 12, 68000, 'Arquitectura de Sistemas'),
  (2, 'Dr. Rafael Gómez', 1, 7, 54000, 'Bases de Datos'),
  (3, 'Dra. Nadia Benítez', 2, 10, 64000, 'Aprendizaje Automático'),
  (4, 'Prof. Hugo Salazar', 2, 4, 46000, 'Visualización de Datos'),
  (5, 'Dr. Arturo Peña', 3, 18, 72000, 'Estadística Bayesiana'),
  (6, 'Profa. Marina León', 4, 6, 49000, 'Interfaces de Usuario'),
  (7, 'Prof. Sergio Cárdenas', 3, 9, 58000, NULL);

INSERT INTO cursos VALUES
  (1, 'INF-101', 'Fundamentos de Bases de Datos', 1, 2, 4, 35),
  (2, 'INF-204', 'Arquitectura Web Moderna', 1, 1, 5, 30),
  (3, 'DAT-110', 'Introducción al Análisis de Datos', 2, 4, 4, 40),
  (4, 'DAT-305', 'Modelos Predictivos', 2, 3, 5, 25),
  (5, 'MAT-102', 'Probabilidad y Estadística', 3, 5, 4, 45),
  (6, 'MAT-210', 'Álgebra Lineal Computacional', 3, 7, 4, 35),
  (7, 'DIS-108', 'Diseño Centrado en el Usuario', 4, 6, 3, 28),
  (8, 'INF-310', 'Sistemas Distribuidos', 1, NULL, 5, 20);

INSERT INTO estudiantes VALUES
  (1, 'Ana Belén Torres', 'Ingeniería', 5, 9.2, 50),
  (2, 'Bruno Delgado', 'Ciencia de Datos', 3, 8.4, 25),
  (3, 'Carla Jiménez', 'Ingeniería', 7, 9.5, 100),
  (4, 'Daniela Ríos', 'Diseño', 4, 7.8, NULL),
  (5, 'Esteban Vargas', 'Ciencia de Datos', 6, 8.9, 50),
  (6, 'Fernanda Soto', 'Matemáticas', 2, 8.1, NULL),
  (7, 'Gabriel Luna', 'Ingeniería', 5, 7.4, NULL),
  (8, 'Irene Campos', 'Ciencia de Datos', 8, 9.1, 75),
  (9, 'Joaquín Reyes', 'Matemáticas', 4, 6.9, NULL),
  (10, 'Laura Espinoza', 'Diseño', 6, 8.7, 25);

INSERT INTO inscripciones VALUES
  (1, 1, 1, '2025-1', 9.4),
  (2, 1, 2, '2025-1', 9.0),
  (3, 2, 1, '2025-1', 8.2),
  (4, 2, 3, '2025-1', 8.7),
  (5, 3, 2, '2025-1', 9.8),
  (6, 3, 4, '2025-1', 9.3),
  (7, 4, 7, '2025-1', 8.0),
  (8, 5, 3, '2025-1', 8.8),
  (9, 5, 4, '2025-1', 9.1),
  (10, 6, 5, '2025-1', 8.3),
  (11, 7, 1, '2025-1', 7.1),
  (12, 8, 4, '2025-1', NULL),
  (13, 9, 5, '2025-1', 6.8),
  (14, 9, 6, '2025-1', NULL);
`
  },

  clinica: {
    id: 'clinica',
    name: 'Clínica Médica (Demo)',
    nameEn: 'Medical Clinic (Demo)',
    description: 'Especialidades, médicos, pacientes, citas y tratamientos. Ideal para practicar JOINs, fechas, costos y valores NULL.',
    descriptionEn: 'Specialties, doctors, patients, appointments, and treatments. Great for practicing JOINs, dates, costs, and NULL values.',
    icon: 'heart-pulse',
    sql: `
CREATE TABLE especialidades (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  piso INTEGER NOT NULL,
  tarifa_base REAL NOT NULL
);

CREATE TABLE medicos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  especialidad_id INTEGER REFERENCES especialidades(id),
  anios_servicio INTEGER NOT NULL,
  turno TEXT NOT NULL,
  consultorio TEXT
);

CREATE TABLE pacientes (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  ciudad TEXT NOT NULL,
  edad INTEGER NOT NULL,
  grupo_sanguineo TEXT NOT NULL,
  alergias TEXT
);

CREATE TABLE citas (
  id INTEGER PRIMARY KEY,
  paciente_id INTEGER NOT NULL REFERENCES pacientes(id),
  medico_id INTEGER NOT NULL REFERENCES medicos(id),
  fecha_cita TEXT NOT NULL,
  estado TEXT NOT NULL,
  costo REAL NOT NULL,
  diagnostico TEXT
);

CREATE TABLE tratamientos (
  id INTEGER PRIMARY KEY,
  cita_id INTEGER NOT NULL REFERENCES citas(id),
  medicamento TEXT NOT NULL,
  duracion_dias INTEGER NOT NULL,
  precio REAL NOT NULL
);

INSERT INTO especialidades VALUES
  (1, 'Cardiología', 2, 95.00),
  (2, 'Pediatría', 1, 65.00),
  (3, 'Dermatología', 3, 80.00),
  (4, 'Traumatología', 2, 90.00),
  (5, 'Neurología', 4, 110.00),
  (6, 'Oftalmología', 3, 75.00);

INSERT INTO medicos VALUES
  (1, 'Dra. Beatriz Morales', 1, 14, 'mañana', 'C-201'),
  (2, 'Dr. Fernando Aguirre', 1, 8, 'tarde', 'C-204'),
  (3, 'Dra. Patricia Luna', 2, 11, 'mañana', 'C-102'),
  (4, 'Dr. Óscar Ramírez', 2, 5, 'tarde', 'C-105'),
  (5, 'Dra. Valeria Soto', 3, 9, 'mañana', 'C-301'),
  (6, 'Dr. Héctor Núñez', 4, 16, 'mañana', 'C-208'),
  (7, 'Dra. Mónica Delgado', 5, 12, 'tarde', NULL);

INSERT INTO pacientes VALUES
  (1, 'Mateo Cabrera', 'Quito', 34, 'O+', NULL),
  (2, 'Camila Duarte', 'Guayaquil', 8, 'A+', 'Polen'),
  (3, 'Sebastián Ponce', 'Cuenca', 52, 'B+', 'Penicilina'),
  (4, 'Luciana Vera', 'Quito', 27, 'O-', NULL),
  (5, 'Emilio Paredes', 'Ambato', 45, 'A-', 'Ibuprofeno'),
  (6, 'Renata Ortiz', 'Guayaquil', 12, 'O+', NULL),
  (7, 'Nicolás Bravo', 'Quito', 61, 'AB+', 'Mariscos'),
  (8, 'Antonia Flores', 'Cuenca', 29, 'A+', NULL),
  (9, 'Rodrigo Salas', 'Loja', 39, 'B-', NULL),
  (10, 'Paula Méndez', 'Quito', 19, 'O+', 'Látex');

INSERT INTO citas VALUES
  (1, 1, 1, '2025-05-02', 'completada', 95.00, 'Chequeo preventivo normal'),
  (2, 2, 3, '2025-05-03', 'completada', 65.00, 'Alergia estacional leve'),
  (3, 3, 1, '2025-05-05', 'completada', 110.00, 'Hipertensión controlada'),
  (4, 4, 5, '2025-05-07', 'completada', 80.00, 'Dermatitis de contacto'),
  (5, 5, 6, '2025-05-09', 'completada', 95.00, 'Esguince de tobillo'),
  (6, 6, 4, '2025-05-11', 'completada', 65.00, 'Control pediátrico'),
  (7, 7, 2, '2025-05-14', 'pendiente', 95.00, NULL),
  (8, 3, 7, '2025-05-16', 'completada', 120.00, 'Migraña tensional'),
  (9, 8, 5, '2025-05-18', 'cancelada', 80.00, NULL),
  (10, 1, 6, '2025-05-20', 'completada', 90.00, 'Contractura lumbar'),
  (11, 9, 2, '2025-05-22', 'pendiente', 95.00, NULL);

INSERT INTO tratamientos VALUES
  (1, 2, 'Antihistamínico infantil', 7, 18.50),
  (2, 3, 'Enalapril 10mg', 30, 24.00),
  (3, 4, 'Crema hidratante hipoalergénica', 14, 32.00),
  (4, 5, 'Analgésico antiinflamatorio', 10, 15.00),
  (5, 5, 'Vendaje elástico compresivo', 15, 12.50),
  (6, 8, 'Sumatriptán 50mg', 5, 28.00),
  (7, 10, 'Relajante muscular', 7, 21.00);
`
  }
};
