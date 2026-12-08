import AppModal from '../AppModal/AppModal';
import AppButton, { type AppButtonProps } from '../Buttons/AppButton/AppButton';

import styles from './AppConfirm.module.css';

export type AppConfirmProps = {
    title: string;
    message: string;
    confirmLabel?: string;
    confirmTone?: AppButtonProps['tone'];
    isOpen: boolean;
    onConfirm: () => void;
    onCancel: () => void;
};

export default function AppConfirm({
    title,
    message,
    confirmLabel = 'Confirmer',
    confirmTone = 'neutral',
    isOpen,
    onConfirm,
    onCancel,
}: AppConfirmProps) {
    return (
        <AppModal showCloseButton={false} onClose={onCancel} isOpen={isOpen}>
            <div className={styles.confirmCard}>
                <h2>{title}</h2>
                <p className={styles.appConfirmMessage}>{message}</p>
                <div className={styles.appConfirmButtonWrapper}>
                    <AppButton data-autofocus onClick={onCancel}>
                        Annuler
                    </AppButton>
                    <AppButton tone={confirmTone} onClick={onConfirm}>
                        {confirmLabel}
                    </AppButton>
                </div>
            </div>
        </AppModal>
    );
}
