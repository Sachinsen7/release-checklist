import { buildSchema } from 'graphql';
import type { createRepository } from './repository.js';
import { STEPS } from '../shared/releases.js';

export const schema = buildSchema(`
  enum ReleaseStatus { planned ongoing done }
  type Release {
    id: ID!
    name: String!
    date: String!
    status: ReleaseStatus!
    additionalInfo: String!
    completedSteps: [Int!]!
  }
  input CreateReleaseInput {
    name: String!
    date: String!
    additionalInfo: String
  }
  type Query {
    releases: [Release!]!
    release(id: ID!): Release
    steps: [String!]!
  }
  type Mutation {
    createRelease(input: CreateReleaseInput!): Release!
    setStep(id: ID!, step: Int!, completed: Boolean!): Release!
    updateAdditionalInfo(id: ID!, additionalInfo: String!): Release!
    deleteRelease(id: ID!): Boolean!
  }
`);

export function createRoot(repo: ReturnType<typeof createRepository>) {
  return {
    releases: () => repo.releases(),
    release: ({ id }: { id: string }) => repo.release(id),
    steps: () => STEPS,
    createRelease: ({ input }: { input: Parameters<typeof repo.createRelease>[0] }) => repo.createRelease(input),
    setStep: ({ id, step, completed }: { id: string; step: number; completed: boolean }) => repo.setStep(id, step, completed),
    updateAdditionalInfo: ({ id, additionalInfo }: { id: string; additionalInfo: string }) => repo.updateAdditionalInfo(id, additionalInfo),
    deleteRelease: ({ id }: { id: string }) => repo.deleteRelease(id)
  };
}
