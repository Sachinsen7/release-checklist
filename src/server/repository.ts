import { GraphQLError } from 'graphql';
import { completedSteps, statusOf, STEPS, type Release } from '../shared/releases.js';

export interface Database {
  query<T extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

type Row = {
  id: string;
  name: string;
  date: Date | string;
  additional_info: string;
  completed_mask: number;
};

export type QueryMode = 'baseline' | 'optimized';

const columns = 'id, name, date, additional_info, completed_mask';

function toRelease(row: Row): Release {
  return {
    id: row.id,
    name: row.name,
    date: new Date(row.date).toISOString(),
    additionalInfo: row.additional_info,
    completedSteps: completedSteps(row.completed_mask),
    status: statusOf(row.completed_mask)
  };
}

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

function checkId(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) badInput('Invalid release ID.');
}

function infoText(value: string) {
  if (value.length > 4000) badInput('Additional information must be at most 4000 characters.');
  return value;
}

function required(row?: Row): Release {
  if (!row) throw new GraphQLError('Release not found.', { extensions: { code: 'NOT_FOUND' } });
  return toRelease(row);
}

export function createRepository(db: Database, mode: QueryMode = 'optimized') {
  async function find(id: string) {
    checkId(id);
    const { rows } = await db.query<Row>(`SELECT ${columns} FROM releases WHERE id = $1`, [id]);
    return rows[0] ? toRelease(rows[0]) : null;
  }

  return {
    async releases() {
      if (mode === 'baseline') {
        const { rows } = await db.query<{ id: string }>('SELECT id FROM releases ORDER BY date DESC, id DESC');
        const releases = await Promise.all(rows.map(({ id }) => find(id)));
        return releases.filter((release): release is Release => release !== null);
      }
      const { rows } = await db.query<Row>(`SELECT ${columns} FROM releases ORDER BY date DESC, id DESC`);
      return rows.map(toRelease);
    },
    release: find,
    async createRelease(input: { name: string; date: string; additionalInfo?: string | null }) {
      const name = input.name.trim();
      if (!name || name.length > 200) badInput('Name must contain 1 to 200 characters.');
      const date = new Date(input.date);
      if (!Number.isFinite(date.getTime()) || !/^\d{4}-\d{2}-\d{2}T/.test(input.date)) badInput('Enter a valid ISO date and time.');
      const { rows } = await db.query<Row>(`INSERT INTO releases (name, date, additional_info) VALUES ($1, $2, $3) RETURNING ${columns}`, [name, date.toISOString(), infoText(input.additionalInfo ?? '')]);
      return required(rows[0]);
    },
    async setStep(id: string, step: number, completed: boolean) {
      checkId(id);
      if (!Number.isInteger(step) || step < 0 || step >= STEPS.length) badInput('Invalid checklist step.');
      const operator = completed ? '|' : '& ~';
      const { rows } = await db.query<Row>(`UPDATE releases SET completed_mask = completed_mask ${operator} $2::integer WHERE id = $1 RETURNING ${columns}`, [id, 1 << step]);
      return required(rows[0]);
    },
    async updateAdditionalInfo(id: string, additionalInfo: string) {
      checkId(id);
      const { rows } = await db.query<Row>(`UPDATE releases SET additional_info = $2 WHERE id = $1 RETURNING ${columns}`, [id, infoText(additionalInfo)]);
      return required(rows[0]);
    },
    async deleteRelease(id: string) {
      checkId(id);
      const { rows } = await db.query<{ id: string }>('DELETE FROM releases WHERE id = $1 RETURNING id', [id]);
      return Boolean(rows.length);
    }
  };
}
