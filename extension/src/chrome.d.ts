declare namespace chrome {
  namespace runtime {
    function sendMessage(message: unknown, callback?: (response: any) => void): void;
    const onMessage: {
      addListener(
        cb: (
          message: any,
          sender: unknown,
          sendResponse: (res?: any) => void,
        ) => boolean | void,
      ): void;
    };
  }
  namespace storage {
    const local: {
      get(keys: string[] | Record<string, unknown>, cb: (items: Record<string, any>) => void): void;
      set(items: Record<string, unknown>, cb?: () => void): void;
    };
  }
}
