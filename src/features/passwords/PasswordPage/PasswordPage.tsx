import { useEffect, useState } from 'react';

import AppModal from '../../../components/ui/AppModal/AppModal';
import AppButton from '../../../components/ui/Buttons/AppButton/AppButton';
import IconButton from '../../../components/ui/Buttons/IconButton/IconButton';
import { reportError } from '../../errors/errorStore';
import PasswordForm from '../PasswordForm/PasswordForm';
import PasswordTable from '../PasswordTable/PasswordTable';
import {
    addLoginEntry,
    deleteLoginEntry,
    duplicateLoginEntry,
    listLoginEntries,
    modifyLoginEntry,
} from '../api';
import { type LoginEntry, type NewLoginEntry } from '../types';

import styles from './PasswordPage.module.css';

export default function PasswordPage({ onLock }: { onLock: () => void }) {
    const [loginEntries, setLoginEntries] = useState<LoginEntry[]>([]);
    const [modal, setModal] = useState(false);

    const closeModal = () => {
        setModal(false);
    };

    const refreshLoginEntries = async () => {
        setLoginEntries(await listLoginEntries());
    };

    useEffect(() => {
        const loadLoginEntries = async () => {
            try {
                await refreshLoginEntries();
            } catch (error) {
                reportError(
                    error,
                    "Impossible d'afficher la liste de mots de passe. Relancez l'application.",
                );
            }
        };
        loadLoginEntries();
    }, []);

    const handleAdd = async (loginEntry: NewLoginEntry) => {
        try {
            await addLoginEntry(loginEntry);
            await refreshLoginEntries();
            closeModal();
        } catch (error) {
            reportError(error, "Impossible d'ajouter le mot de passe. Réessayez.");
            throw error;
        }
    };

    const handleModify = async (newLoginEntry: NewLoginEntry, loginEntryToModifyId: string) => {
        try {
            await modifyLoginEntry(loginEntryToModifyId, newLoginEntry);
            await refreshLoginEntries();
        } catch (error) {
            reportError(error, 'Impossible de modifier le mot de passe. Réessayez.');
            throw error;
        }
    };

    const handleDelete = async (loginEntryId: string) => {
        try {
            await deleteLoginEntry(loginEntryId);
            await refreshLoginEntries();
        } catch (error) {
            reportError(error, 'Impossible de supprimer le mot de passe. Réessayez.');
        }
    };

    const handleDuplicate = async (loginEntryToDupId: string) => {
        try {
            await duplicateLoginEntry(loginEntryToDupId);
            await refreshLoginEntries();
        } catch (error) {
            reportError(error, 'Impossible de dupliquer le mot de passe. Réessayez.');
        }
    };

    return (
        <div className={styles.passwordPageContainer}>
            <div className={styles.passwordPageHeader}>
                <h1>Mots de passe</h1>
                <div className={styles.headerButton}>
                    <AppButton
                        onClick={() => {
                            setModal(true);
                        }}
                    >
                        + Ajouter
                    </AppButton>
                    <span className={styles.headerSeparator}></span>
                    <IconButton
                        variant="ghost"
                        size="sm"
                        label="Verrouiller le coffre"
                        icon="lock"
                        onClick={onLock}
                    />
                </div>
            </div>
            <PasswordTable
                loginEntries={loginEntries}
                onDuplicate={handleDuplicate}
                onDelete={handleDelete}
                onModify={handleModify}
            />
            <AppModal isOpen={modal} onClose={closeModal}>
                <h2>Ajouter un mot de passe</h2>
                {modal && <PasswordForm onSubmitEntry={handleAdd} />}
            </AppModal>
        </div>
    );
}
