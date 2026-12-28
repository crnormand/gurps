import { ChatProcessors } from '@module/chat.js'

import SlamChatProcessor from './slam-chat-processor.js'

export namespace Unarmed {
  export function init() {
    ChatProcessors.registerProcessor(new SlamChatProcessor())
  }
}
