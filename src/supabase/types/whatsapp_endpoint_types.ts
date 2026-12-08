//===================================
// Subset of open-bsp-api/.../_shared/types/whatsapp_endpoint_types.ts
// Only the outgoing media components used by template parameters, and the
// interactive object a sent interactive message holds, are needed UI-side; the
// full endpoint-send message types are not used.
//===================================

export type OutgoingImage = {
  type: "image";
  image: ({ id: string } | { link: string }) & { caption?: string };
};

export type OutgoingVideo = {
  type: "video";
  video: ({ id: string } | { link: string }) & { caption?: string };
};

export type OutgoingDocument = {
  type: "document";
  document: ({ id: string } | { link: string }) & {
    caption?: string;
    filename?: string;
  };
};

// Interactive: a message that offers its reader choices, composed at send
// time (no approval, unlike a template's buttons) and sent only inside the
// 24h window. A tap comes back as a webhook `interactive` message
// (button_reply, list_reply), a shape of its own.
// https://developers.facebook.com/docs/whatsapp/cloud-api/messages/interactive-reply-buttons-messages
// https://developers.facebook.com/docs/whatsapp/cloud-api/messages/interactive-list-messages
// https://developers.facebook.com/docs/whatsapp/cloud-api/messages/interactive-cta-url-messages
// https://developers.facebook.com/docs/whatsapp/cloud-api/messages/location-request-messages

export type InteractiveMediaRef = { id: string } | { link: string };

export type InteractiveHeader =
  | { type: "text"; text: string }
  | { type: "image"; image: InteractiveMediaRef }
  | { type: "video"; video: InteractiveMediaRef }
  | { type: "document"; document: InteractiveMediaRef };

type InteractiveText = { text: string };

/** Up to 3 reply buttons, a title of at most 20 characters each. */
export type InteractiveButtons = {
  type: "button";
  header?: InteractiveHeader;
  body: InteractiveText;
  footer?: InteractiveText;
  action: {
    buttons: { type: "reply"; reply: { id: string; title: string } }[];
  };
};

/** A button that opens a list: up to 10 rows, in sections; a text header. */
export type InteractiveList = {
  type: "list";
  header?: { type: "text"; text: string };
  body: InteractiveText;
  footer?: InteractiveText;
  action: {
    button: string;
    sections: {
      title?: string;
      rows: { id: string; title: string; description?: string }[];
    }[];
  };
};

/** One button that opens a URL. */
export type InteractiveCtaUrl = {
  type: "cta_url";
  header?: InteractiveHeader;
  body: InteractiveText;
  footer?: InteractiveText;
  action: {
    name: "cta_url";
    parameters: { display_text: string; url: string };
  };
};

/** A button that asks the contact for their location. */
export type InteractiveLocationRequest = {
  type: "location_request_message";
  body: InteractiveText;
  action: { name: "send_location" };
};

export type OutgoingInteractiveObject =
  | InteractiveButtons
  | InteractiveList
  | InteractiveCtaUrl
  | InteractiveLocationRequest;
