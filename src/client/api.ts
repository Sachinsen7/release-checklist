import type { Release } from '../shared/releases';

const fields = 'id name date status additionalInfo completedSteps';

async function request<T>(query: string, variables?: object): Promise<T> {
  const response = await fetch('/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables })
  });
  const result = await response.json();
  if (!response.ok || result.errors?.length) {
    throw new Error(result.errors?.[0]?.message ?? 'Unable to connect to the API.');
  }
  return result.data;
}

export const api = {
  list: () => request<{ releases: Release[]; steps: string[] }>(`query { releases { ${fields} } steps }`),
  create: (input: { name: string; date: string; additionalInfo: string }) =>
    request<{ createRelease: Release }>(`mutation Create($input: CreateReleaseInput!) { createRelease(input: $input) { ${fields} } }`, { input }),
  step: (id: string, step: number, completed: boolean) =>
    request<{ setStep: Release }>(`mutation Step($id: ID!, $step: Int!, $completed: Boolean!) { setStep(id: $id, step: $step, completed: $completed) { ${fields} } }`, { id, step, completed }),
  info: (id: string, additionalInfo: string) =>
    request<{ updateAdditionalInfo: Release }>(`mutation Info($id: ID!, $additionalInfo: String!) { updateAdditionalInfo(id: $id, additionalInfo: $additionalInfo) { ${fields} } }`, { id, additionalInfo }),
  remove: (id: string) =>
    request<{ deleteRelease: boolean }>('mutation Delete($id: ID!) { deleteRelease(id: $id) }', { id })
};
