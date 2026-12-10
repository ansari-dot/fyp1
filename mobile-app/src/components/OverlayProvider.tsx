import React, { useEffect, useState } from 'react';
import { ActionBottomSheet, ActionSheetOption } from './ActionBottomSheet';
import { CustomDialog, DialogButton, DialogTone } from './CustomDialog';
import { Ionicons } from '@expo/vector-icons';

export interface ShowDialogParams {
  title: string;
  message?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: DialogTone;
  buttons?: DialogButton[];
}

export interface ShowActionSheetParams {
  title?: string;
  subtitle?: string;
  options: ActionSheetOption[];
  cancelLabel?: string;
}

type OverlayController = {
  showDialog: (params: ShowDialogParams) => void;
  showActionSheet: (params: ShowActionSheetParams) => void;
};

let activeController: OverlayController | null = null;

export const appDialog = {
  show(params: ShowDialogParams) {
    activeController?.showDialog(params);
  },
  info(title: string, message?: string, buttons?: DialogButton[]) {
    activeController?.showDialog({ title, message, tone: 'default', buttons });
  },
  success(title: string, message?: string, buttons?: DialogButton[]) {
    activeController?.showDialog({ title, message, tone: 'success', buttons });
  },
  warning(title: string, message?: string, buttons?: DialogButton[]) {
    activeController?.showDialog({ title, message, tone: 'warning', buttons });
  },
  error(title: string, message?: string, buttons?: DialogButton[]) {
    activeController?.showDialog({ title, message, tone: 'danger', buttons });
  },
  confirm(params: {
    title: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    destructive?: boolean;
    onConfirm: () => void | Promise<void>;
  }) {
    activeController?.showDialog({
      title: params.title,
      message: params.message,
      tone: params.destructive ? 'danger' : 'warning',
      buttons: [
        { text: params.cancelText || 'Cancel', style: 'cancel' },
        {
          text: params.confirmText || 'Confirm',
          style: params.destructive ? 'destructive' : 'default',
          onPress: params.onConfirm,
        },
      ],
    });
  },
};

export const appActionSheet = {
  show(params: ShowActionSheetParams) {
    activeController?.showActionSheet(params);
  },
};

export const OverlayProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialogState, setDialogState] = useState<(ShowDialogParams & { visible: boolean })>({
    visible: false,
    title: '',
  });
  const [sheetState, setSheetState] = useState<(ShowActionSheetParams & { visible: boolean })>({
    visible: false,
    options: [],
  });

  useEffect(() => {
    activeController = {
      showDialog: (params) => setDialogState({ ...params, visible: true }),
      showActionSheet: (params) => setSheetState({ ...params, visible: true }),
    };
    return () => {
      activeController = null;
    };
  }, []);

  return (
    <>
      {children}
      <CustomDialog
        visible={dialogState.visible}
        title={dialogState.title}
        message={dialogState.message}
        icon={dialogState.icon}
        tone={dialogState.tone}
        buttons={dialogState.buttons}
        onClose={() => setDialogState((prev) => ({ ...prev, visible: false }))}
      />
      <ActionBottomSheet
        visible={sheetState.visible}
        title={sheetState.title}
        subtitle={sheetState.subtitle}
        options={sheetState.options}
        cancelLabel={sheetState.cancelLabel}
        onClose={() => setSheetState((prev) => ({ ...prev, visible: false }))}
      />
    </>
  );
};
