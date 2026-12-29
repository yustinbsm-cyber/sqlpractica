# SQLPractica

Plataforma web interactiva para practicar SQL paso a paso utilizando **tu propia base de datos**.

## Características principales

- **100% local en tu navegador** (impulsada por SQLite WebAssembly): tus archivos nunca se suben a ningún servidor externo.
- **Carga múltiple de formatos**:
  - Archivos binarios SQLite (`.sqlite`, `.db`, `.sqlite3`)
  - Dumps / scripts `.sql` (SQLite, PostgreSQL incluyendo `COPY ... FROM stdin`, y MySQL)
  - Uno o varios archivos `.csv` (inferencia automática de delimitador y tipos de columna)
- **Generación dinámica de ejercicios**: analiza tablas, tipos, distribuciones numéricas, prefijos de texto, valores `NULL` y claves foráneas (explícitas o inferidas) para construir 20 lecciones interactivas (desde `SELECT` básico hasta `JOIN`, `LEFT JOIN`, `NULL`, `GROUP BY`, `HAVING`, `INSERT/UPDATE/DELETE`, `CREATE/ALTER/DROP`, Subconsultas y `UNION/EXCEPT`).
- **3 bases de datos predeterminadas listas para usar** (sin necesidad de subir archivos):
  1. **Tienda Online** (`categorias`, `productos`, `clientes`, `pedidos`, `detalle_pedidos`)
  2. **Academia Universitaria** (`departamentos`, `profesores`, `cursos`, `estudiantes`, `inscripciones`)
  3. **Clínica Médica** (`especialidades`, `medicos`, `pacientes`, `citas`, `tratamientos`)
- **Validación en tiempo real** con pistas, soluciones de referencia, modo sandbox seguro para modificaciones y **Consola Libre SQL** con exportación a CSV.

## Cómo ejecutar

```bash
cd /home/benk/Work/sqlpractica
./start.sh
```

Luego abre `http://localhost:8080` en tu navegador.
