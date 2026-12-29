import type { ApiClient } from '@dovetail-dev/core'
import type { MemberOption, TeamBrief } from '../types'

export async function fetchMemberOptions(api: ApiClient): Promise<MemberOption[]> {
  const data = await api.get<{ items: MemberOption[] }>('api/v1/tasks/options')
  return data.items ?? []
}

export async function fetchMyTeams(api: ApiClient): Promise<TeamBrief[]> {
  const data = await api.get<{ items: TeamBrief[] }>('api/v1/teams/my')
  return data.items ?? []
}
