import { useMutation, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { API_ROUTES, API_URL, SUCCESS_TIMEOUT } from 'data-services/constants'
import { ServerOccurrenceSet } from 'data-services/models/occurrence-set'
import { getAuthHeader } from 'data-services/utils'
import { useUser } from 'utils/user/userContext'

interface OccurrenceSetFieldValues {
  name: string
  projectId: string
  occurrenceIds: string[]
}

export const useCreateOccurrenceSet = (onSuccess?: (id: string) => void) => {
  const { user } = useUser()
  const queryClient = useQueryClient()

  const { mutateAsync, isLoading, isSuccess, reset, error } = useMutation({
    // The API creates an empty set, then adds the occurrences. If the add is
    // refused, the new set is deleted so no empty set is left behind.
    mutationFn: async (fieldValues: OccurrenceSetFieldValues) => {
      const headers = getAuthHeader(user)
      const { data } = await axios.post<ServerOccurrenceSet>(
        `${API_URL}/${API_ROUTES.OCCURRENCE_SETS}/`,
        { name: fieldValues.name, project: Number(fieldValues.projectId) },
        { headers }
      )
      const setUrl = `${API_URL}/${API_ROUTES.OCCURRENCE_SETS}/${data.id}/`
      try {
        await axios.post(
          `${setUrl}add/`,
          { occurrence_ids: fieldValues.occurrenceIds.map(Number) },
          { headers }
        )
      } catch (error) {
        await axios.delete(setUrl, { headers }).catch(() => undefined)
        throw error
      }
      return data
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries([API_ROUTES.OCCURRENCE_SETS])
      queryClient.invalidateQueries([API_ROUTES.OCCURRENCE_SET_CHOICES])
      onSuccess?.(`${data.id}`)
      setTimeout(reset, SUCCESS_TIMEOUT)
    },
  })

  return { createOccurrenceSet: mutateAsync, isLoading, isSuccess, error }
}
