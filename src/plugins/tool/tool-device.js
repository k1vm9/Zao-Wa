import { getDevice } from 'baileys';

async function deviceCommand(message, client) {

    const remoteJid = message.key.remoteJid;

     try {
        // Execute the get device command

        const quotedMessageId = message.message.extendedTextMessage.contextInfo.stanzaId;

        const device = getDevice(quotedMessageId);

        await client.sendMessage(remoteJid, {text: `_The target is using an ${device} system_`})


    } catch (error) {

        await client.sendMessage(remoteJid, { text: `_Error: Unable to get device info. ${error.message}_`});
    }


}

const handler = async (m, { sock }) => {
    const stanzaId = m.message?.extendedTextMessage?.contextInfo?.stanzaId;
    if (!stanzaId) return m.reply("رد على رسالة باستخدام .device.");

    return deviceCommand(m, sock);
};

handler.help = ["device"];
handler.tags = ["tools"];
handler.command = /^device$/iu;

export default handler;
