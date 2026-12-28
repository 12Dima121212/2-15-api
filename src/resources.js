
import { HttpError, json, body, text } from './http.js';

const statuses = ['todo', 'in_progress', 'done'];
const priorities = ['low', 'medium', 'high'];

function choice(value, allowed) {
  if (!allowed.includes(value)) {
    throw new HttpError(400, 'Invalid value');
  }

  return value;
}

function validateDate(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    throw new HttpError(400, 'Invalid dueDate');
  }

  const date = new Date(value + 'T00:00:00Z');

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new HttpError(400, 'Invalid dueDate');
  }

  return value;
}

async function values(db, table, data, owner) {
  if (table === 'projects') {
    return [
      text(data.name, 120),
      text(data.description ?? '', 2000, false),
    ];
  }

  const projectId =
    data.projectId ?? data.project_id ?? null;

  if (projectId !== null) {
    if (typeof projectId !== 'string') {
      throw new HttpError(400, 'Invalid project');
    }

    const project = await db.prepare(`
      SELECT id FROM projects
      WHERE id = ? AND owner_id = ?
    `).bind(projectId, owner).first();

    if (!project) {
      throw new HttpError(404, 'Project not found');
    }
  }

  return [
    text(data.title, 160),
    text(data.description ?? '', 2000, false),
    choice(data.status ?? 'todo', statuses),
    choice(data.priority ?? 'medium', priorities),
    projectId,
    validateDate(data.dueDate),
  ];
}

export async function resourceRoute(
  request,
  db,
  path,
  owner,
) {
  const match = path.match(
    /^\/api\/(tasks|projects)(?:\/([a-zA-Z0-9-]+))?$/,
  );

  if (!match) {
    throw new HttpError(404, 'Not found');
  }

  const [, table, rawId] = match;
  const id = rawId ?? null;
  const method = request.method;

  const fields = table === 'projects'
    ? ['name', 'description']
    : [
        'title',
        'description',
        'status',
        'priority',
        'projectId',
        'dueDate',
      ];

  // Отримання власних записів
  if (method === 'GET' && id === null) {
    const { results } = await db.prepare(`
      SELECT * FROM ${table}
      WHERE owner_id = ?
      ORDER BY createdAt DESC, id DESC
    `).bind(owner).all();

    return json(results);
  }

  // Отримання одного запису
  if (method === 'GET' && id !== null) {
    const row = await db.prepare(`
      SELECT * FROM ${table}
      WHERE id = ? AND owner_id = ?
    `).bind(id, owner).first();

    if (!row) {
      throw new HttpError(404, 'Not found');
    }

    return json(row);
  }

  // Створення запису
  if (method === 'POST' && id === null) {
    const data = await body(request);
    const v = await values(db, table, data, owner);

    const newId = crypto.randomUUID();
    const timestamp = new Date().toISOString();

    const columns = [
      'id',
      ...fields,
      'owner_id',
      'createdAt',
      'updatedAt',
    ];

    const placeholders =
      columns.map(() => '?').join(', ');

    const row = await db.prepare(`
      INSERT INTO ${table}
        (${columns.join(', ')})
      VALUES (${placeholders})
      RETURNING *
    `).bind(
      newId,
      ...v,
      owner,
      timestamp,
      timestamp,
    ).first();

    return json(row, 201);
  }

  // Редагування власного запису
  if (method === 'PUT' && id !== null) {
    const existing = await db.prepare(`
      SELECT id FROM ${table}
      WHERE id = ? AND owner_id = ?
    `).bind(id, owner).first();

    if (!existing) {
      throw new HttpError(404, 'Not found');
    }

    const data = await body(request);
    const v = await values(db, table, data, owner);

    const assignments =
      fields.map(field => `${field} = ?`).join(', ');

    const row = await db.prepare(`
      UPDATE ${table}
      SET ${assignments}, updatedAt = ?
      WHERE id = ? AND owner_id = ?
      RETURNING *
    `).bind(
      ...v,
      new Date().toISOString(),
      id,
      owner,
    ).first();

    if (!row) {
      throw new HttpError(404, 'Not found');
    }

    return json(row);
  }

  // Видалення власного запису
  if (method === 'DELETE' && id !== null) {
    if (table === 'projects') {
      const result = await db.prepare(`
        DELETE FROM projects
        WHERE id = ? AND owner_id = ?
        AND NOT EXISTS (
          SELECT 1 FROM tasks
          WHERE projectId = projects.id
        )
      `).bind(id, owner).run();

      if (!result.meta.changes) {
        const existing = await db.prepare(`
          SELECT id FROM projects
          WHERE id = ? AND owner_id = ?
        `).bind(id, owner).first();

        if (!existing) {
          throw new HttpError(404, 'Not found');
        }

        throw new HttpError(
          409,
          'Project is not empty',
        );
      }

      return json({ ok: true });
    }

    const result = await db.prepare(`
      DELETE FROM tasks
      WHERE id = ? AND owner_id = ?
    `).bind(id, owner).run();

    if (!result.meta.changes) {
      throw new HttpError(404, 'Not found');
    }

    return json({ ok: true });
  }

  throw new HttpError(405, 'Method not allowed');
}
