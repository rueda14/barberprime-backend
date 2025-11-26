// server.js
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import db from './db.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// ================================
// ROTAS DE USUÁRIOS (RF01 + RF02)
// ================================

// Cadastro de usuário
app.post('/usuarios', async (req, res) => {
  const { nome, email, senha } = req.body;

  if (!nome || !email || !senha) {
    return res.status(400).json({ erro: 'Nome, e-mail e senha são obrigatórios.' });
  }

  try {
    // Verifica se email já existe
    const existe = await db.query(
      'SELECT id FROM usuarios WHERE email = $1',
      [email]
    );

    if (existe.rowCount > 0) {
      return res.status(400).json({ erro: 'E-mail já cadastrado.' });
    }

    const senhaHash = await bcrypt.hash(senha, 10);

    const result = await db.query(
      'INSERT INTO usuarios (nome, email, senha_hash) VALUES ($1, $2, $3) RETURNING id, nome, email',
      [nome, email, senhaHash]
    );

    return res.status(201).json({
      mensagem: 'Usuário cadastrado com sucesso.',
      usuario: result.rows[0]
    });
  } catch (err) {
    console.error('Erro ao cadastrar usuário:', err);
    return res.status(500).json({ erro: 'Erro interno ao cadastrar usuário.' });
  }
});

// Login de usuário
app.post('/login', async (req, res) => {
  const { email, senha } = req.body;

  if (!email || !senha) {
    return res.status(400).json({ erro: 'E-mail e senha são obrigatórios.' });
  }

  try {
    const result = await db.query(
      'SELECT * FROM usuarios WHERE email = $1',
      [email]
    );

    if (result.rowCount === 0) {
      return res.status(401).json({ erro: 'Usuário ou senha inválidos.' });
    }

    const usuario = result.rows[0];

    const confere = await bcrypt.compare(senha, usuario.senha_hash);
    if (!confere) {
      return res.status(401).json({ erro: 'Usuário ou senha inválidos.' });
    }

    // Sem JWT: só devolvemos os dados básicos
    return res.json({
      mensagem: 'Login realizado com sucesso.',
      usuario: {
        id: usuario.id,
        nome: usuario.nome,
        email: usuario.email
      }
    });
  } catch (err) {
    console.error('Erro no login:', err);
    return res.status(500).json({ erro: 'Erro interno ao realizar login.' });
  }
});

// ================================
// ROTAS DE AGENDAMENTOS (já tinham)
// ================================

// Criar agendamento
app.post('/agendamentos', async (req, res) => {
  const {
    nome_cliente,
    email,
    telefone,
    servico,
    data,
    hora,
    observacoes
  } = req.body;

  try {
    const result = await db.query(
      `INSERT INTO agendamentos
      (nome_cliente, email, telefone, servico, data, hora, observacoes)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
      RETURNING *`,
      [nome_cliente, email, telefone, servico, data, hora, observacoes]
    );

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: "Erro ao criar agendamento" });
  }
});

// Listar agendamentos
app.get('/agendamentos', async (req, res) => {
  try {
    const result = await db.query(
      "SELECT * FROM agendamentos ORDER BY data, hora"
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: "Erro ao listar agendamentos" });
  }
});

// Deletar agendamento
app.delete('/agendamentos/:id', async (req, res) => {
  try {
    await db.query("DELETE FROM agendamentos WHERE id = $1", [req.params.id]);
    res.json({ mensagem: "Agendamento removido" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ erro: "Erro ao deletar agendamento" });
  }
});

// ================================
// ================================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
});

