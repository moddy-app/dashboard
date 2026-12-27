import { api } from '@/lib/auth'
import type { CustomMessage, MessageTemplate, SentMessage } from '@/lib/custom-messages'

const BASE = (guildId: string) => `/guilds/${guildId}/messages`

export interface SentResult {
  message_id: string
  channel_id: string
  url: string
}

export async function listTemplates(guildId: string): Promise<MessageTemplate[]> {
  return (await api(`${BASE(guildId)}/templates`)) as MessageTemplate[]
}

export async function createTemplate(
  guildId: string,
  name: string,
  message: CustomMessage
): Promise<MessageTemplate> {
  return (await api(`${BASE(guildId)}/templates`, {
    method: 'POST',
    body: JSON.stringify({ name, message }),
  })) as MessageTemplate
}

export async function updateTemplate(
  guildId: string,
  id: string,
  name: string,
  message: CustomMessage
): Promise<MessageTemplate> {
  return (await api(`${BASE(guildId)}/templates/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ name, message }),
  })) as MessageTemplate
}

export async function deleteTemplate(guildId: string, id: string): Promise<void> {
  await api(`${BASE(guildId)}/templates/${id}`, { method: 'DELETE' })
}

export async function listSentMessages(guildId: string): Promise<SentMessage[]> {
  return (await api(`${BASE(guildId)}/history?limit=100`)) as SentMessage[]
}

export async function sendCustomMessage(
  guildId: string,
  channelId: string,
  message: CustomMessage,
  locale: string
): Promise<SentResult> {
  return (await api(`${BASE(guildId)}/send`, {
    method: 'POST',
    body: JSON.stringify({ channel_id: channelId, message, locale }),
  })) as SentResult
}

export async function editCustomMessage(
  guildId: string,
  messageId: string,
  message: CustomMessage,
  locale: string
): Promise<SentResult> {
  return (await api(`${BASE(guildId)}/${messageId}`, {
    method: 'PUT',
    body: JSON.stringify({ message, locale }),
  })) as SentResult
}
